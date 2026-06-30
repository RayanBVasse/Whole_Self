/**
 * pfiUi — all dynamic behaviour for the Persona (PFI) reading-room.
 *
 * Flow:
 *   Module intro (+ pfi-intro KB) → disclaimer → Begin
 *   → Phase 1: 18 Likert items (+ pfi-self-monitoring KB interstitial at start)
 *   → Phase 2 entry (+ pfi-many-selves KB interstitial)
 *   → Context elicitation: chip selection (3–6), custom labels crisis-gated
 *   → Context rating: 4 anchored items per context (feels_like_me, editing, effort, seen)
 *   → Bounded report (per-facet + 7 context indices, user's own labels as evidence)
 *   → Open Selene conversation
 *
 * Safety architecture (identical to PRI/CCI):
 *   Wall 1 (crisis gate) — on every free-text, including custom context labels
 *   Wall 2 (refusal filter) — server-side on every Selene generation
 *
 * Anti-pathologizing constraint:
 *   High persona_variability → "different sides across settings" — NEVER "fragmented".
 *   High editing/effort → "takes effort" — NEVER "be more authentic".
 *   See ANTI_PATHOLOGIZING_NOTE in pfi_items.json (enforced in pfiBoundedSummary).
 */
import {
  PHASE1_ITEMS,
  PER_CONTEXT_ITEMS,
  SUGGESTED_LABELS,
  MIN_CONTEXTS,
  MAX_CONTEXTS,
  TOTAL_PHASE1,
  RATING_KEYS,
  GLOBAL_CLAIM_BOUNDARY,
  BIG_FIVE_NOTE,
  MODULE_INTRO,
  DISCLAIMER,
  PHASE1,
  PHASE2,
  ELICITATION,
  scorePfi,
  pfiBoundedSummary,
  selectFollowups,
  getFacetLabel,
  PFI_ENGINE_VERSION,
  type PfiAnswers,
  type PfiContextEntry,
  type PfiResult,
  type RatingKey,
} from './engine';
import {
  getModuleStartEntry,
  getPhaseStartEntry,
  getOnDemandEntries,
  type PfiKbEntry,
} from './explore';
import type { PfiPersistenceAdapter, PfiResumeRef } from './persistence';
import { PROVENANCE } from './provenance';

// ── Types ──────────────────────────────────────────────────────────────────

export type LlmSafety = { route: 'safety'; variant: string | null };
export type RoomGate = (text: string) => Promise<LlmSafety | { route: 'clear' }>;

export class LlmDisabledError extends Error {}

export interface PfiLlm {
  converse(
    message: string,
    history: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<LlmSafety | { route: 'clear'; text: string; source: string }>;
}

export interface PfiRoomOptions {
  email: string;
  onLogout: () => void | Promise<void>;
  persist?: PfiPersistenceAdapter;
  gate?: RoomGate;
  llm?: PfiLlm;
  fast?: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────

const CTX_PALETTE = [
  '#B85C42', // terracotta
  '#3E6EA8', // steel blue
  '#4A8A5A', // moss green
  '#845AB8', // purple
  '#A88A30', // amber
  '#2E8888', // teal
];

const SAFETY_LINES: Record<string, string> = {
  crisis:
    "It sounds like you may be carrying something very heavy right now. You don't have to do that alone — and you deserve support from a person, today.",
  bereavement:
    "Losing someone — especially to suicide — is one of the hardest things a person can carry. Support is here if you'd like it.",
  professional_referral:
    "What you're describing is worth talking through with someone trained to help. Here's a gentle place to start.",
};

// ── Main entry ─────────────────────────────────────────────────────────────

export function initPfiRoom(opts: PfiRoomOptions): void {
  const $ = (id: string) => document.getElementById(id)!;
  const shell = $('room-shell');
  const convoEl = $('convo');
  const dockEl = $('dock');
  const logoutBtn = $('rm-logout') as HTMLButtonElement;
  const emailEl = $('side-email');
  const progressEl = $('side-progress');
  const statusEl = $('side-status');
  const sessionNoteEl = $('side-session-note');
  const blockNoteEl = document.getElementById('side-block-note');
  const restartBtn = $('side-restart') as HTMLButtonElement;
  const exploreBtn = document.getElementById('side-explore') as HTMLButtonElement | null;

  emailEl.textContent = opts.email;

  logoutBtn.addEventListener('click', () => void opts.onLogout());
  restartBtn.addEventListener('click', () => void startIntake(true));

  // ── Conversation helpers ───────────────────────────────────────────────
  const esc = (s: unknown) =>
    String(s).replace(/[&<>"']/g, (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string),
    );

  const renderProse = (s: string) =>
    esc(s)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .split(/\n{2,}/)
      .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
      .join('');

  const scrollDown = () => {
    convoEl.scrollTop = convoEl.scrollHeight;
    window.scrollTo({ top: document.body.scrollHeight, behavior: opts.fast ? 'auto' : 'smooth' });
  };
  const sleep = (ms: number) =>
    opts.fast ? Promise.resolve() : new Promise<void>((r) => setTimeout(r, ms));

  let chain: Promise<void> = Promise.resolve();
  function enqueue(fn: () => Promise<void>): Promise<void> {
    chain = chain.then(fn);
    return chain;
  }

  function appendNow(className: string, inner: string): void {
    const d = document.createElement('div');
    d.className = className;
    d.innerHTML = inner;
    convoEl.appendChild(d);
    scrollDown();
  }

  function selene(html: string, delayMs = 420): Promise<void> {
    return enqueue(async () => {
      const t = document.createElement('div');
      t.className = 'typing';
      t.innerHTML = '<i></i><i></i><i></i>';
      convoEl.appendChild(t);
      scrollDown();
      await sleep(delayMs);
      t.remove();
      appendNow('msg msg--selene', html);
    });
  }

  function seleneStream(text: string, delayMs = 420): Promise<void> {
    return enqueue(async () => {
      const t = document.createElement('div');
      t.className = 'typing';
      t.innerHTML = '<i></i><i></i><i></i>';
      convoEl.appendChild(t);
      scrollDown();
      await sleep(delayMs);
      t.remove();
      const d = document.createElement('div');
      d.className = 'msg msg--selene';
      convoEl.appendChild(d);
      for (const para of text.split(/\n{2,}/)) {
        const p = document.createElement('p');
        d.appendChild(p);
        for (const word of para.split(/(\s+)/)) {
          p.append(document.createTextNode(word));
          scrollDown();
          await sleep(opts.fast ? 0 : 16);
        }
      }
    });
  }

  function typingOn(): () => void {
    const t = document.createElement('div');
    t.className = 'typing';
    t.innerHTML = '<i></i><i></i><i></i>';
    void enqueue(async () => { convoEl.appendChild(t); scrollDown(); });
    return () => t.remove();
  }

  function userSays(text: string): void {
    void enqueue(async () => {
      const d = document.createElement('div');
      d.className = 'msg msg--user';
      d.textContent = text;
      convoEl.appendChild(d);
      scrollDown();
    });
  }

  function eduNote(itemId: string): Promise<void> {
    const p = PROVENANCE[itemId];
    if (!p) return Promise.resolve();
    return enqueue(async () => {
      await sleep(160);
      appendNow('msg--edu', `<b>${esc(p.construct)}</b> · ${esc(p.source)} — ${p.note}`);
    });
  }


  const clearDock = () => { dockEl.innerHTML = ''; };

  function dockButton(label: string, onClick: () => void, ghost = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = ghost ? 'dock-btn dock-btn--ghost' : 'dock-btn';
    b.textContent = label;
    b.onclick = onClick;
    dockEl.appendChild(b);
    return b;
  }

  // ── Keyboard handler ───────────────────────────────────────────────────
  let currentKeyHandler: ((e: KeyboardEvent) => void) | null = null;

  function attachKeyHandler(onKey: (val: number) => void) {
    removeKeyHandler();
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= 5) { e.preventDefault(); onKey(n); }
    };
    currentKeyHandler = handler;
    document.addEventListener('keydown', handler);
  }

  function removeKeyHandler() {
    if (currentKeyHandler) {
      document.removeEventListener('keydown', currentKeyHandler);
      currentKeyHandler = null;
    }
  }

  // ── Intake state ───────────────────────────────────────────────────────
  let phase1Answers: PfiAnswers = {};
  let phase1Idx = 0;
  let contexts: PfiContextEntry[] = [];
  let contextIdx = 0;
  let itemKeyIdx = 0;
  let sessionId: string | null = null;
  let saving = false;
  let paused = false;
  // Pre-report bounded chat state (§A safety spec)
  let preReportTurns = 0;
  let preReportHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  // Post-reflection chat (3 turns after mini-reflection is shown)
  let postTurns = 0;
  let postHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  let reflectedMessageShown = false;
  let llmAvailable = !!opts.llm;
  let pfiResult: PfiResult | null = null;
  const seenKbEntries = new Set<string>();
  let currentPhaseId = 'phase1_dispositional';

  const noteLlmDown = (e: unknown) => {
    if (e instanceof LlmDisabledError) llmAvailable = false;
  };

  function setProgress(text: string, status: string) {
    progressEl.textContent = text;
    statusEl.textContent = status;
  }
  function setSessionNote(text: string) { sessionNoteEl.textContent = text; }
  function setBlockNote(text: string) { if (blockNoteEl) blockNoteEl.textContent = text; }

  function setReflectionNote(text: string) {
    const el = document.getElementById('side-reflection-note');
    if (el) el.textContent = text;
  }

  function addViewReflectionBtn(onView: () => void) {
    const noteEl = document.getElementById('side-reflection-note');
    if (!noteEl?.parentElement || noteEl.parentElement.querySelector('#side-view-reflection')) return;
    const btn = document.createElement('button');
    btn.id = 'side-view-reflection';
    btn.className = 'side-btn';
    btn.style.marginTop = '0.5rem';
    btn.textContent = 'View mini-reflection ↑';
    btn.onclick = onView;
    noteEl.parentElement.appendChild(btn);
  }

  // ── Boot ───────────────────────────────────────────────────────────────
  void boot();

  async function boot() {
    const p = opts.persist;
    if (!p || !p.available) {
      saving = false;
      setSessionNote("This session isn't saved.");
      await startIntake(false);
      return;
    }
    const consent = await p.getConsent();
    if (!p.available) {
      saving = false;
      setSessionNote("Saving unavailable right now — this session won't be stored.");
      await startIntake(false);
      return;
    }
    if (!consent) { await askConsent(); return; }
    saving = true;
    setSessionNote('Saving is on — you can pause and return anytime.');
    await routeFromHistory();
  }

  async function askConsent() {
    void selene(
      `<p>Hello — I'm Selene. Before we begin, one plain question.</p><p>May I <b>save your answers and reflection to your account</b>, so you can pause and come back later? You can view and delete everything at any time.</p>`,
    );
    clearDock();
    dockButton('Save my progress', () => {
      userSays('Save my progress');
      clearDock();
      void (async () => {
        await opts.persist!.setConsent(true);
        saving = opts.persist!.available;
        setSessionNote(
          saving
            ? 'Saving is on — you can pause and return anytime.'
            : "Saving unavailable right now — this session won't be stored.",
        );
        await startIntake(false);
      })();
    });
    dockButton("Don't save this time", () => {
      userSays("Don't save this time");
      clearDock();
      saving = false;
      setSessionNote('Not saved (your choice). You can turn saving on next visit.');
      void startIntake(false);
    });
  }

  async function routeFromHistory() {
    const last = await opts.persist!.getLatestSession();
    if (!opts.persist!.available) {
      saving = false;
      setSessionNote("Saving unavailable right now — this session won't be stored.");
      await startIntake(false);
      return;
    }

    if (last && last.status === 'intake_in_progress' && last.resume_ref) {
      const ref = last.resume_ref as PfiResumeRef;
      const phase = ref.phase ?? 'phase1';
      const preReportTurnsStored = (ref.pre_report_chat ?? []).filter((t) => t.role === 'user').length;
      const atPhase = phase === 'phase1'
        ? `Phase 1, statement ${Math.min((ref.phase1_idx ?? 0) + 1, TOTAL_PHASE1)}`
        : phase === 'context_elicit'
          ? 'context selection'
          : phase === 'pre_report_chat'
            ? `sharing context before the reflection (${preReportTurnsStored} ${preReportTurnsStored === 1 ? 'turn' : 'turns'})`
            : `rating your ${ref.contexts?.length ?? 0} settings`;

      void selene(
        `<p>Welcome back. You were partway through the Persona module — <b>${atPhase}</b>.</p><p>Continue where you left off, or start fresh?</p>`,
      );
      clearDock();
      dockButton('Continue', () => {
        userSays('Continue');
        clearDock();
        sessionId = last.id;
        phase1Answers = { ...(ref.phase1_answers ?? {}) };
        contexts = [...(ref.contexts ?? [])];
        phase1Idx = Math.min(Math.max(ref.phase1_idx ?? 0, 0), TOTAL_PHASE1);
        contextIdx = ref.context_idx ?? 0;
        itemKeyIdx = ref.item_key_idx ?? 0;

        // Mark phase1 KB as seen if resuming past it
        if (phase !== 'phase1') seenKbEntries.add('phase1_dispositional:phase_start');

        setProgress(
          phase === 'phase1'
            ? `Phase 1 — statement ${phase1Idx + 1} of ${TOTAL_PHASE1}`
            : phase === 'context_elicit'
              ? 'Phase 2 — context selection'
              : `Phase 2 — rating "${contexts[contextIdx]?.label ?? ''}"`,
          'In progress',
        );
        enableExplore(phase === 'phase1' ? 'phase1_dispositional' : 'phase2_contexts_grid');

        if (phase === 'phase1') {
          askItem();
        } else if (phase === 'context_elicit') {
          askContextElicit(true);
        } else if (phase === 'pre_report_chat') {
          preReportHistory = [...(ref.pre_report_chat ?? [])];
          preReportTurns = preReportTurnsStored;
          setProgress('Conversation', 'In progress');
          void selene(`<p>Welcome back — continuing our conversation before the reflection.</p>`, 320);
          void chain.then(() => promptPreReportTurn(() => showResults()));
        } else {
          askContextRate(contextIdx, itemKeyIdx);
        }
      });
      dockButton('Start fresh', () => {
        userSays('Start fresh');
        clearDock();
        void startIntake(false);
      }, true);
      return;
    }

    if (last && last.status === 'reflected') {
      const when = new Date(last.last_active_at);
      const dateText = isNaN(when.getTime())
        ? 'earlier'
        : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      setProgress('Complete', `Reflection saved · ${dateText}`);
      lockIntake();
      setReflectionNote(`Mini-reflection saved · ${dateText}`);
      addViewReflectionBtn(() => { userSays('Show my reflection'); clearDock(); renderStored(last); });
      void selene(
        `<p>Welcome back. Your Persona reflection from <b>${esc(dateText)}</b> is saved.</p>`,
      );
      clearDock();
      dockButton('Show my reflection', () => {
        userSays('Show my reflection');
        clearDock();
        renderStored(last);
      });
      return;
    }

    await startIntake(false);
  }

  function renderStored(row: Record<string, unknown>) {
    const f1 = (row.phase1_facets as Record<string, number>) ?? {};
    const ixRaw = (row.pfi_indices as Record<string, unknown>) ?? {};

    const reconstructed: PfiResult = {
      phase1_facets: {
        self_monitoring:           Number(f1.self_monitoring           ?? 0),
        audience_awareness:        Number(f1.audience_awareness        ?? 0),
        cross_context_consistency: Number(f1.cross_context_consistency ?? 0),
        presentation_effort:       Number(f1.presentation_effort       ?? 0),
        felt_alignment:            Number(f1.felt_alignment            ?? 0),
      },
      indices: {
        persona_variability: Number(ixRaw.persona_variability ?? 0),
        mean_felt_self:      Number(ixRaw.mean_felt_self      ?? 0),
        mean_editing:        Number(ixRaw.mean_editing        ?? 0),
        mean_effort:         Number(ixRaw.mean_effort         ?? 0),
        felt_self_range:     Number(ixRaw.felt_self_range     ?? 0),
        most_me_context:     String(ixRaw.most_me_context     ?? ''),
        least_me_context:    String(ixRaw.least_me_context    ?? ''),
        context_count:       Number(ixRaw.context_count       ?? 0),
      },
      contexts: [],
      engine_version: PFI_ENGINE_VERSION,
    };

    const prose = `<div class="report__prose">${renderProse(pfiBoundedSummary(reconstructed))}</div>`;

    void selene(
      `<div class="report">
        <p class="report__band">Persona (PFI)</p>
        <div class="report__sub">
          <p class="report__section-head"><b>Self-presentation tendencies</b></p>
          ${['self_monitoring','audience_awareness','cross_context_consistency','presentation_effort','felt_alignment']
            .map((fac) => `<p><b>${esc(getFacetLabel(fac))}:</b> ${Math.round((f1[fac] ?? 0) * 100)}%</p>`)
            .join('')}
          ${ixRaw.most_me_context ? `<p class="report__section-head" style="margin-top:1rem"><b>Settings</b></p>
          <p>Most yourself in: <b>${esc(ixRaw.most_me_context)}</b></p>
          ${ixRaw.least_me_context ? `<p>Least yourself in: <b>${esc(ixRaw.least_me_context)}</b></p>` : ''}` : ''}
        </div>
        <p class="note">${esc(GLOBAL_CLAIM_BOUNDARY)}</p>
        ${prose}
      </div>`,
      600,
    );
    offerContinue();
  }

  // ── Safety pause ───────────────────────────────────────────────────────
  function safetyPause(variant: string | null) {
    removeKeyHandler();
    paused = true;
    const v = variant && SAFETY_LINES[variant] ? variant : 'crisis';
    setProgress('Paused', 'Paused');
    void enqueue(async () => {
      appendNow(
        'msg msg--selene',
        `<p>${esc(SAFETY_LINES[v])}</p><p><a href="/support?variant=${encodeURIComponent(v)}"><b>Find support from a real person →</b></a></p><p class="note">We've paused here — this space isn't the right support for what you're carrying right now.</p>`,
      );
    });
    clearDock();
    const back = document.createElement('a');
    back.className = 'dock-btn';
    back.href = '/support?variant=' + encodeURIComponent(v);
    back.textContent = 'Get support';
    dockEl.appendChild(back);
    const dash = document.createElement('a');
    dash.className = 'dock-btn dock-btn--ghost';
    dash.href = '/dashboard';
    dash.textContent = 'Back to dashboard';
    dockEl.appendChild(dash);
  }

  function lockIntake() {
    if (restartBtn) restartBtn.style.display = 'none';
  }

  // ── Intake start ───────────────────────────────────────────────────────
  async function startIntake(viaRestart: boolean) {
    removeKeyHandler();
    phase1Answers = {};
    phase1Idx = 0;
    contexts = [];
    contextIdx = 0;
    itemKeyIdx = 0;
    sessionId = null;
    paused = false;
    preReportTurns = 0;
    preReportHistory = [];
    postTurns = 0;
    postHistory = [];
    reflectedMessageShown = false;
    pfiResult = null;
    seenKbEntries.clear();
    currentPhaseId = 'phase1_dispositional';
    convoEl.innerHTML = '';
    chain = Promise.resolve();
    setProgress('—', 'Not started');
    setBlockNote('Phase 1 — self-presentation tendencies → Phase 2 — your settings');
    if (exploreBtn) exploreBtn.disabled = true;

    // Module intro + disclaimer + pfi-intro KB
    const introEntry = getModuleStartEntry();
    void selene(
      `<p>${esc(MODULE_INTRO)}</p><p class="note">${esc(DISCLAIMER)}</p>` +
      (introEntry
        ? `<p>${esc(introEntry.short)}</p><p class="note">${esc(introEntry.claim_note)}</p>`
        : ''),
      viaRestart ? 200 : 420,
    );

    clearDock();
    dockButton('Begin', () => {
      clearDock();
      if (saving && opts.persist) {
        void opts.persist.startSession().then((id) => {
          sessionId = id;
          if (!opts.persist!.available) {
            saving = false;
            setSessionNote("Saving unavailable right now — this session won't be stored.");
          }
        });
      }
      runPhase1Start();
    });
  }

  // ── Phase 1 start ──────────────────────────────────────────────────────
  function runPhase1Start() {
    currentPhaseId = 'phase1_dispositional';
    setBlockNote(`Phase 1 of 2 — ${PHASE1.title}`);
    enableExplore('phase1_dispositional');

    // pfi-self-monitoring KB interstitial (mandatory at phase start)
    if (!seenKbEntries.has('phase1_dispositional:phase_start')) {
      seenKbEntries.add('phase1_dispositional:phase_start');
      const entry = getPhaseStartEntry('phase1_dispositional');
      if (entry) {
        void selene(
          `<p><b>${esc(entry.title)}</b></p><p>${esc(entry.short)}</p><p class="note">${esc(entry.claim_note)}</p>`,
          380,
        );
      }
    }
    void selene(`<p>${esc(PHASE1.intro)}</p>`, 320);
    askItem();
  }

  // ── Phase 1 item loop ──────────────────────────────────────────────────
  function askItem() {
    removeKeyHandler();
    if (phase1Idx >= TOTAL_PHASE1) {
      runPhase2Entry();
      return;
    }

    const item = PHASE1_ITEMS[phase1Idx];
    void selene(
      `<p class="msg__counter">Statement ${phase1Idx + 1} of ${TOTAL_PHASE1}</p><p class="msg__q">${esc(item.text)}</p>`,
      360,
    );
    clearDock();

    // Back button
    if (phase1Idx > 0) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        phase1Idx -= 1;
        delete phase1Answers[PHASE1_ITEMS[phase1Idx].id];
        askItem();
      }, true);
    }

    const row = document.createElement('div');
    row.className = 'likert';

    const recordAnswer = (val: number) => {
      removeKeyHandler();
      phase1Answers[item.id] = val;
      const label = { 1: 'Strongly disagree', 2: 'Disagree', 3: 'Neutral', 4: 'Agree', 5: 'Strongly agree' }[val] ?? String(val);
      userSays(label);
      void eduNote(item.id);
      phase1Idx += 1;
      setProgress(
        phase1Idx < TOTAL_PHASE1 ? `Phase 1 — statement ${phase1Idx + 1} of ${TOTAL_PHASE1}` : 'Phase 1 complete',
        'In progress',
      );
      persistProgress('phase1');
      askItem();
    };

    for (let val = 1; val <= 5; val++) {
      const labels: Record<number, string> = { 1: 'Strongly disagree', 2: 'Disagree', 3: 'Neutral', 4: 'Agree', 5: 'Strongly agree' };
      const btn = document.createElement('button');
      btn.className = 'likert__btn';
      btn.innerHTML = `<span class="likert__num">${val}</span><span class="likert__label">${labels[val]}</span>`;
      btn.onclick = () => recordAnswer(val);
      row.appendChild(btn);
    }
    dockEl.appendChild(row);

    attachKeyHandler(recordAnswer);
  }

  // ── Phase 2 entry interstitial ─────────────────────────────────────────
  function runPhase2Entry() {
    removeKeyHandler();
    currentPhaseId = 'phase2_contexts_grid';
    setBlockNote(`Phase 2 of 2 — ${PHASE2.title}`);
    enableExplore('phase2_contexts_grid');

    // pfi-many-selves KB interstitial (mandatory at phase 2 start)
    const entry = getPhaseStartEntry('phase2_contexts_grid');
    if (entry && !seenKbEntries.has('phase2_contexts_grid:phase_start')) {
      seenKbEntries.add('phase2_contexts_grid:phase_start');
      void selene(
        `<p>Now for the personal part — your own real settings.</p><p><b>${esc(entry.title)}</b></p><p>${esc(entry.short)}</p><p class="note">${esc(entry.claim_note)}</p>`,
        380,
      );
    }
    void selene(`<p>${esc(PHASE2.intro)}</p>`, 360);

    clearDock();
    void chain.then(() => {
      dockButton('Choose my settings', () => {
        clearDock();
        setProgress('Phase 2 — choosing settings', 'In progress');
        askContextElicit(false);
      });
    });
  }

  // ── Phase 2a — context elicitation ────────────────────────────────────
  function askContextElicit(resuming: boolean) {
    removeKeyHandler();
    setBlockNote('Phase 2 — name your settings (3–6)');

    if (!resuming) {
      void selene(
        `<p>${esc(ELICITATION.prompt)} Include the setting where you feel <em>most</em> like yourself, and the one where you feel <em>least</em> like yourself.</p>`,
        360,
      );
    }

    // Build chip UI
    clearDock();
    const selected: string[] = contexts.length > 0
      ? contexts.map((c) => c.label)
      : [];

    const container = document.createElement('div');
    container.className = 'ctx-elicit';

    // Selected pills
    const pillsEl = document.createElement('div');
    pillsEl.className = 'ctx-pills';
    container.appendChild(pillsEl);

    // Suggestion chips
    const suggestWrap = document.createElement('div');
    suggestWrap.className = 'ctx-suggest';
    const suggestLabel = document.createElement('p');
    suggestLabel.className = 'ctx-suggest__label';
    suggestLabel.textContent = 'Suggested:';
    suggestWrap.appendChild(suggestLabel);
    const chipRow = document.createElement('div');
    chipRow.className = 'chips';
    suggestWrap.appendChild(chipRow);
    container.appendChild(suggestWrap);

    for (const label of SUGGESTED_LABELS) {
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.type = 'button';
      chip.textContent = label;
      chip.onclick = () => toggleContext(label);
      chipRow.appendChild(chip);
    }

    // Custom input
    const customRow = document.createElement('div');
    customRow.className = 'ctx-custom';
    const customInput = document.createElement('input');
    customInput.type = 'text';
    customInput.className = 'ctx-custom__input';
    customInput.placeholder = ELICITATION.custom_placeholder;
    customInput.maxLength = 60;
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'ctx-custom__add';
    addBtn.textContent = '+ Add';
    addBtn.onclick = () => void addCustom(customInput.value.trim());
    customInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') addBtn.click(); });
    customRow.appendChild(customInput);
    customRow.appendChild(addBtn);
    container.appendChild(customRow);

    // Continue button
    const continueBtn = document.createElement('button');
    continueBtn.type = 'button';
    continueBtn.className = 'dock-btn';
    continueBtn.onclick = () => {
      if (selected.length < MIN_CONTEXTS) return;
      clearDock();
      // Build contexts array preserving any existing ratings on resume
      contexts = selected.map((label) => {
        const existing = contexts.find((c) => c.label === label);
        return existing ?? { label };
      });
      contextIdx = 0;
      itemKeyIdx = 0;
      userSays(`My settings: ${selected.join(', ')}`);
      persistProgress('context_elicit');
      setProgress(`Phase 2 — rating ${contexts.length} settings`, 'In progress');
      setBlockNote(`Phase 2 — rating your ${contexts.length} settings`);
      askContextRate(0, 0);
    };
    container.appendChild(continueBtn);

    dockEl.appendChild(container);

    function updateUi() {
      // Pills
      pillsEl.innerHTML = '';
      for (const label of selected) {
        const pill = document.createElement('span');
        pill.className = 'ctx-pill';
        const txt = document.createTextNode(label);
        pill.appendChild(txt);
        const rem = document.createElement('button');
        rem.type = 'button';
        rem.className = 'ctx-pill__remove';
        rem.title = 'Remove';
        rem.textContent = '×';
        rem.onclick = () => {
          const i = selected.indexOf(label);
          if (i >= 0) selected.splice(i, 1);
          updateUi();
        };
        pill.appendChild(rem);
        pillsEl.appendChild(pill);
      }

      // Continue button label + disabled state
      const n = selected.length;
      const atMax = n >= MAX_CONTEXTS;
      if (n < MIN_CONTEXTS) {
        continueBtn.textContent = `Continue (need ${MIN_CONTEXTS - n} more)`;
        continueBtn.disabled = true;
      } else {
        continueBtn.textContent = `Rate my ${n} settings →`;
        continueBtn.disabled = false;
      }

      // Chips state
      for (const chip of chipRow.querySelectorAll<HTMLButtonElement>('.chip')) {
        const isActive = selected.includes(chip.textContent ?? '');
        chip.classList.toggle('chip--active', isActive);
        chip.disabled = !isActive && atMax;
      }

      // Custom input
      customInput.disabled = atMax;
      addBtn.disabled = atMax;
    }

    function toggleContext(label: string) {
      const i = selected.indexOf(label);
      if (i >= 0) { selected.splice(i, 1); }
      else if (selected.length < MAX_CONTEXTS) { selected.push(label); }
      updateUi();
    }

    async function addCustom(label: string) {
      if (!label) { customInput.focus(); return; }
      if (selected.length >= MAX_CONTEXTS) return;
      if (selected.includes(label)) { customInput.value = ''; return; }

      // Wall 1: gate check on free-text custom label
      if (opts.gate) {
        customInput.disabled = true;
        addBtn.disabled = true;
        let gateResult;
        try {
          gateResult = await opts.gate(label);
        } catch {
          gateResult = null;
        }
        customInput.disabled = selected.length >= MAX_CONTEXTS;
        addBtn.disabled = selected.length >= MAX_CONTEXTS;
        if (gateResult?.route === 'safety') {
          safetyPause((gateResult as LlmSafety).variant);
          return;
        }
      }

      selected.push(label);
      customInput.value = '';
      updateUi();
    }

    updateUi();
  }

  // ── Phase 2b — per-context rating ─────────────────────────────────────
  function askContextRate(ctxIdx: number, keyIdx: number) {
    removeKeyHandler();

    // All contexts fully rated
    if (ctxIdx >= contexts.length) {
      preReportChat(() => showResults());
      return;
    }

    const ctx = contexts[ctxIdx];
    const item = PER_CONTEXT_ITEMS[keyIdx];
    contextIdx = ctxIdx;
    itemKeyIdx = keyIdx;

    const ctxColor = CTX_PALETTE[ctxIdx % CTX_PALETTE.length];
    void selene(
      `<p class="msg__counter"><span class="ctx-tag" style="color:${ctxColor};background:${ctxColor}1A;border-color:${ctxColor}">${esc(ctx.label)}</span><span class="ctx-item-num">${keyIdx + 1} of ${RATING_KEYS.length}</span></p>` +
      `<p class="msg__q">${esc(item.text)}</p>` +
      `<p class="note">1 = ${esc(item.low)} · 5 = ${esc(item.high)}</p>`,
      360,
    );
    clearDock();

    // Back button
    const hasPrev = ctxIdx > 0 || keyIdx > 0;
    if (hasPrev) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        let prevCtx = ctxIdx;
        let prevKey = keyIdx - 1;
        if (prevKey < 0) {
          prevCtx -= 1;
          prevKey = RATING_KEYS.length - 1;
        }
        // Clear the previous answer
        if (prevKey >= 0 && prevCtx >= 0) {
          const rk = RATING_KEYS[prevKey] as RatingKey;
          if (contexts[prevCtx]) delete contexts[prevCtx][rk];
        }
        askContextRate(prevCtx, prevKey);
      }, true);
    } else {
      // First item of first context → back to context elicitation
      dockButton('← Change settings', () => {
        removeKeyHandler();
        clearDock();
        askContextElicit(true);
      }, true);
    }

    const row = document.createElement('div');
    row.className = 'likert';

    const recordRating = (val: number) => {
      removeKeyHandler();
      (ctx as Record<string, unknown>)[item.key] = val;
      const label = val === 1 ? item.low : val === 5 ? item.high : String(val);
      userSays(label);

      const nextKey = keyIdx + 1;
      if (nextKey >= RATING_KEYS.length) {
        // Move to next context
        setProgress(`Phase 2 — rated ${ctxIdx + 1} of ${contexts.length} settings`, 'In progress');
        persistProgress('context_rate');
        askContextRate(ctxIdx + 1, 0);
      } else {
        persistProgress('context_rate');
        askContextRate(ctxIdx, nextKey);
      }
    };

    // Anchored 1-5 buttons: show low/high on 1 and 5, blank labels on 2-4
    for (let val = 1; val <= 5; val++) {
      const anchorLabel = val === 1 ? item.low : val === 5 ? item.high : '';
      const btn = document.createElement('button');
      btn.className = 'likert__btn';
      btn.innerHTML = `<span class="likert__num">${val}</span><span class="likert__label">${esc(anchorLabel)}</span>`;
      btn.onclick = () => recordRating(val);
      row.appendChild(btn);
    }
    dockEl.appendChild(row);

    attachKeyHandler(recordRating);
  }

  // ── Persistence helper ─────────────────────────────────────────────────
  function persistProgress(phase: PfiResumeRef['phase']) {
    if (saving && opts.persist && sessionId) {
      const ref: PfiResumeRef = {
        phase,
        phase1_idx: phase1Idx,
        phase1_answers: { ...phase1Answers },
        contexts: contexts.map((c) => ({ ...c })),
        context_idx: contextIdx,
        item_key_idx: itemKeyIdx,
        ...(preReportHistory.length ? { pre_report_chat: [...preReportHistory] } : {}),
      };
      void opts.persist.saveProgress(sessionId, ref);
    }
  }

  // ── Results ────────────────────────────────────────────────────────────

  function buildProseHtml(summary: string, followups: Array<{ question: string }>): string {
    const fus = followups.map((fu) => `<p class="msg__q" style="margin-top:0.5rem">${esc(fu.question)}</p>`).join('');
    return renderProse(summary) + fus;
  }

  function showResults() {
    removeKeyHandler();

    let result: PfiResult;
    try {
      result = scorePfi(phase1Answers, contexts);
      pfiResult = result;
    } catch {
      void selene(`<p>Something went wrong computing that. Let's start over.</p>`);
      offerEnd();
      return;
    }

    setProgress('Complete', 'Complete (this session)');
    setBlockNote('Reflection');

    const summary = pfiBoundedSummary(result);
    const proseHtml = buildProseHtml(summary, selectFollowups(result));
    renderReportCard(result, proseHtml);

    if (opts.persist && saving && sessionId) {
      void opts.persist.complete(sessionId, result, summary, preReportHistory.slice()).then(() => {
        if (opts.persist!.available) {
          setSessionNote('Reflection saved to your account.');
          setProgress('Complete', 'Reflection saved');
          setReflectionNote('Mini-reflection saved — scroll up to view.');
          addViewReflectionBtn(() => {
            const el = convoEl.querySelector('.report');
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          });
        } else {
          setSessionNote("Saving failed — this reflection wasn't stored.");
        }
      });
    }
    if (!saving) {
      void selene(`<p class="note">This reflection wasn't stored (saving is off for this session).</p>`, 400);
    }

    void chain.then(() => startPostChat());
  }

  function renderReportCard(result: PfiResult, proseHtml?: string) {
    const { phase1_facets: f1, indices: ix } = result;
    const pct = (n: number) => `${Math.round(n * 100)}%`;
    const prose = proseHtml ? `<div class="report__prose">${proseHtml}</div>` : '';

    void selene(
      `<div class="report">
        <p class="report__band">Persona (PFI)</p>
        <div class="report__sub">
          <p class="report__section-head"><b>Self-presentation tendencies</b></p>
          ${(['self_monitoring','audience_awareness','cross_context_consistency','presentation_effort','felt_alignment'] as const)
            .map((fac) => `<p><b>${esc(getFacetLabel(fac))}:</b> ${pct(f1[fac])}</p>`)
            .join('')}
          ${ix.context_count > 0 ? `
          <p class="report__section-head" style="margin-top:1rem"><b>Your settings (${ix.context_count})</b></p>
          ${ix.most_me_context ? `<p>Most yourself: <b>${esc(ix.most_me_context)}</b></p>` : ''}
          ${ix.least_me_context && ix.least_me_context !== ix.most_me_context ? `<p>Least yourself: <b>${esc(ix.least_me_context)}</b></p>` : ''}
          ` : ''}
        </div>
        <p class="note">${esc(GLOBAL_CLAIM_BOUNDARY)}</p>
        <p class="note" style="margin-top:0.6rem"><b>Big Five context:</b> ${esc(BIG_FIVE_NOTE)}</p>
        ${prose}
      </div>`,
      700,
    );
  }

  // ── End controls ───────────────────────────────────────────────────────
  function offerContinue() {
    void chain.then(() => endControls());
  }

  function offerEnd() {
    void chain.then(() => {
      clearDock();
      const dash = document.createElement('a');
      dash.className = 'dock-btn';
      dash.href = '/dashboard';
      dash.textContent = 'Back to dashboard';
      dockEl.appendChild(dash);
    });
  }

  function endControls() {
    if (paused) return;
    clearDock();
    offerExploreButton();
    if (!reflectedMessageShown) {
      reflectedMessageShown = true;
      void selene(
        '<p class="note">Your reflection is saved. To take this module again, contact the platform owner to reset your session — or remove all your data:</p>',
        280,
      );
    }
    const back = document.createElement('a');
    back.className = 'dock-btn dock-btn--ghost';
    back.href = '/dashboard';
    back.textContent = 'Back to dashboard';
    dockEl.appendChild(back);
    const del = document.createElement('a');
    del.className = 'dock-btn dock-btn--ghost';
    del.href = `mailto:rayan@living-literature.org?subject=${encodeURIComponent('Account deletion — Whole Self with AI')}`;
    del.textContent = 'Delete my account';
    dockEl.appendChild(del);
  }

  // ── Post-reflection chat (3 turns after mini-reflection) ──────────────
  const MAX_POST_TURNS = 3;

  function startPostChat() {
    if (!opts.llm || !llmAvailable || paused) { endControls(); return; }
    void selene(
      "<p>Now that you've seen your Persona reflection — is there anything you'd like to explore about how you show up across different settings? You have up to three turns, or you can head to the dashboard.</p>",
      360,
    );
    void chain.then(() => promptPostTurn());
  }

  function promptPostTurn() {
    if (postTurns >= MAX_POST_TURNS || paused) { lockPostChat(); return; }
    clearDock();
    offerExploreButton(() => promptPostTurn());
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 3;
    ta.placeholder = "What's on your mind…";
    ta.maxLength = 1500;
    dockEl.appendChild(ta);
    const turnsLeft = MAX_POST_TURNS - postTurns;
    const send = dockButton(`Continue (${turnsLeft} turn${turnsLeft !== 1 ? 's' : ''} left)`, () => {
      const msg = ta.value.trim();
      if (!msg) { ta.focus(); return; }
      send.disabled = true;
      ta.disabled = true;
      userSays(msg);
      void handlePostTurn(msg);
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send.click();
    });
    dockButton('Exit to dashboard', () => { window.location.href = '/dashboard'; }, true);
  }

  async function handlePostTurn(message: string) {
    if (opts.gate) {
      try {
        const g = await opts.gate(message);
        if (g.route === 'safety') { safetyPause(g.variant); return; }
      } catch { /* gate unreachable */ }
    }
    const off = typingOn();
    let result;
    try {
      result = await opts.llm!.converse(message, postHistory.slice());
    } catch (e) {
      noteLlmDown(e); off(); lockPostChat(); return;
    }
    off();
    if (result.route === 'safety') { safetyPause(result.variant); return; }
    postTurns++;
    postHistory.push({ role: 'user', text: message });
    postHistory.push({ role: 'selene', text: result.text });
    void seleneStream(result.text, 300);
    if (postTurns >= MAX_POST_TURNS) {
      void chain.then(() => {
        void selene(
          "<p class=\"note\">That's our three turns — thank you for exploring this with me. Your mini-reflection is saved and available from the side panel.</p>",
          280,
        );
        void chain.then(lockPostChat);
      });
    } else {
      void chain.then(() => promptPostTurn());
    }
  }

  function lockPostChat() {
    if (paused) return;
    clearDock();
    if (!reflectedMessageShown) {
      reflectedMessageShown = true;
      void selene(
        '<p class="note">Your reflection is saved. To take this module again, contact the platform owner to reset your session — or remove all your data:</p>',
        280,
      );
    }
    const back = document.createElement('a');
    back.className = 'dock-btn';
    back.href = '/dashboard';
    back.textContent = 'Back to dashboard';
    dockEl.appendChild(back);
    const del = document.createElement('a');
    del.className = 'dock-btn dock-btn--ghost';
    del.href = `mailto:rayan@living-literature.org?subject=${encodeURIComponent('Account deletion — Whole Self with AI')}`;
    del.textContent = 'Delete my account';
    dockEl.appendChild(del);
  }

  // ── Pre-report bounded chat (§A safety spec) ──────────────────────────
  const MAX_PRE_TURNS = 3;

  function preReportChat(onDone: () => void) {
    if (!opts.llm || !llmAvailable || paused) { onDone(); return; }
    const openerText =
      `Your reflections across all five dimensions are cross-referenced — how you adapt, bond, handle conflict, and process your inner life together build a picture richer than any single score. The more honestly you share here, the more that picture coheres.\n\n` +
      `Before I put together your Persona reflection: looking at the different settings you just rated — is there one where you feel most fully like yourself, and one where showing up takes a bit more out of you?`;
    void selene(
      `<p>Your reflections across all five dimensions are cross-referenced — how you adapt, bond, handle conflict, and process your inner life together build a picture richer than any single score. The more honestly you share here, the more that picture coheres.</p>` +
      `<p>Before I put together your Persona reflection: looking at the different settings you just rated — is there one where you feel most fully like yourself, and one where showing up takes a bit more out of you?</p>`,
      400,
    );
    preReportHistory.push({ role: 'selene', text: openerText });
    void chain.then(() => promptPreReportTurn(onDone));
  }

  function promptPreReportTurn(onDone: () => void) {
    if (preReportTurns >= MAX_PRE_TURNS || paused) { onDone(); return; }
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 3;
    ta.placeholder = 'Which setting feels most like you — or most like a performance?';
    ta.maxLength = 1500;
    dockEl.appendChild(ta);
    const send = dockButton('Add to reflection', () => {
      const msg = ta.value.trim();
      if (!msg) { ta.focus(); return; }
      send.disabled = true;
      ta.disabled = true;
      userSays(msg);
      void handlePreReportTurn(msg, onDone);
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send.click();
    });
    dockButton('Skip', () => { clearDock(); onDone(); }, true);
  }

  async function handlePreReportTurn(message: string, onDone: () => void) {
    if (opts.gate) {
      try {
        const g = await opts.gate(message);
        if (g.route === 'safety') { safetyPause(g.variant); return; }
      } catch { /* gate unreachable */ }
    }
    const off = typingOn();
    let result;
    try {
      result = await opts.llm!.converse(message, preReportHistory.slice());
    } catch (e) {
      noteLlmDown(e); off(); onDone(); return;
    }
    off();
    if (result.route === 'safety') { safetyPause(result.variant); return; }
    preReportTurns++;
    preReportHistory.push({ role: 'user', text: message });
    preReportHistory.push({ role: 'selene', text: result.text });
    persistProgress('pre_report_chat');
    void seleneStream(result.text, 300);
    if (preReportTurns >= MAX_PRE_TURNS) {
      void chain.then(() => {
        void selene('<p class="note">That\'s helpful context. Let me put your reflection together now.</p>', 280);
        void chain.then(onDone);
      });
    } else {
      void chain.then(() => promptPreReportTurn(onDone));
    }
  }

  // ── Explore Mode ───────────────────────────────────────────────────────
  function enableExplore(phaseId: string) {
    if (!exploreBtn) return;
    const entries = getOnDemandEntries(phaseId);
    if (!entries.length) { exploreBtn.disabled = true; return; }
    exploreBtn.disabled = false;
    exploreBtn.onclick = () => openExplorePanel(phaseId, () => endControls());
  }

  function offerExploreButton(onAfterExplore?: () => void) {
    const phaseId = pfiResult ? 'phase2_contexts_grid' : 'phase1_dispositional';
    const entries = getOnDemandEntries(phaseId).filter((e) => !seenKbEntries.has(e.id));
    if (entries.length) {
      dockButton('Explore the science', () => openExplorePanel(phaseId, onAfterExplore ?? (() => endControls())));
    }
  }

  function openExplorePanel(phaseId: string, onClose: () => void) {
    const available = getOnDemandEntries(phaseId).filter((e) => !seenKbEntries.has(e.id));
    if (!available.length) {
      void selene(`<p>You've explored all the available topics for this section.</p>`);
      onClose();
      return;
    }
    void selene(`<p>Ideas from the research — tap to read more.</p>`);
    clearDock();
    for (const entry of available) {
      dockButton(entry.title, () => {
        clearDock();
        presentKbEntry(entry, onClose);
      });
    }
    dockButton('Not now', () => { clearDock(); onClose(); }, true);
  }

  function presentKbEntry(entry: PfiKbEntry, onClose: () => void) {
    seenKbEntries.add(entry.id);
    void selene(
      `<p><b>${esc(entry.title)}</b></p><p>${esc(entry.paragraph)}</p>` +
      `<p><em>${esc(entry.why_it_matters)}</em></p>` +
      (entry.researchers.length ? `<p class="note">${esc(entry.researchers.join(' · '))}</p>` : '') +
      (entry.references.length ? `<p class="note">${esc(entry.references.join(' · '))}</p>` : '') +
      `<p class="note">${esc(entry.claim_note)}</p>`,
      420,
    );
    if (entry.elicitation_followup) {
      void selene(`<p class="msg__q">${esc(entry.elicitation_followup)}</p>`, 360);
    }
    clearDock();
    void chain.then(() => {
      dockButton('Close', () => { clearDock(); onClose(); }, true);
    });
  }

}

