/**
 * btiUi — all dynamic behaviour for the Beyond Tribes (BTI) reading-room.
 *
 * Flow:
 *   Module intro → Mode choice (Quick=Phase 1 / Complete=Phases 1-3)
 *   → Phase 1: 32 bonding-pattern items (bti-four-patterns KB interstitial)
 *   → [Complete] Phase 2: 12 mechanism items (custom 1/3/5 anchors, no interstitial)
 *   → [Complete] Phase 3: 10 capacity items (bti-capacity KB interstitial)
 *   → Phase 4: optional domain chip selection + dual nourishing/constraining rating
 *   → Bounded report (bti-not-types framing line + leanings + mechanisms + capacity + domains)
 *   → Open Selene conversation
 *
 * Safety architecture (same as PRI/CCI/PFI):
 *   Wall 1 (crisis gate) — on every Selene message; no free-text input in BTI, so no
 *   additional trigger (Phase 4 domain labels are fixed — no custom text, no extra gating).
 *   Wall 2 (refusal filter) — server-side on every Selene generation.
 *
 * Framing invariants:
 *   No type assignment. No developmental arc. No clinical language.
 *   Every dimension gets gifts AND costs. Autonomy is not the goal.
 */
import {
  PHASE1_ITEMS,
  PHASE2_ITEMS,
  PHASE3_ITEMS,
  PER_DOMAIN_ITEMS,
  DOMAIN_OPTIONS,
  TOTAL_PHASE1,
  TOTAL_PHASE2,
  TOTAL_PHASE3,
  TOTAL_COMPLETE,
  GLOBAL_CLAIM_BOUNDARY,
  BIG_FIVE_NOTE,
  MODULE_INTRO,
  DISCLAIMER,
  PHASE1,
  PHASE2,
  PHASE3,
  MECHANISM_SCALE,
  SCALE_LABELS,
  scoreBti,
  btiBoundedSummary,
  selectFollowups,
  getDimLabel,
  getFacetLabel,
  deriveMotifs,
  getBlendNote,
  BTI_ENGINE_VERSION,
  type BtiAnswers,
  type BtiDomainRating,
  type BtiMode,
  type BtiResult,
  type Phase1Scores,
} from './engine';
import {
  getModuleStartEntry,
  getPhaseStartEntry,
  getReportFramingEntry,
  getOnDemandEntries,
  getSectionBreakEntry,
  type BtiKbEntry,
} from './explore';
import type { BtiPersistenceAdapter, BtiResumeRef, BtiSessionFact } from './persistence';
import { PROVENANCE } from './provenance';

// ── Types ──────────────────────────────────────────────────────────────────

export type LlmSafety = { route: 'safety'; variant: string | null };
export type RoomGate = (text: string) => Promise<LlmSafety | { route: 'clear' }>;

export class LlmDisabledError extends Error {}

export interface BtiLlm {
  converse(
    message: string,
    history: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<LlmSafety | { route: 'clear'; text: string; source: string }>;
}

export interface BtiRoomOptions {
  email: string;
  onLogout: () => void | Promise<void>;
  persist?: BtiPersistenceAdapter;
  gate?: RoomGate;
  llm?: BtiLlm;
  fast?: boolean;
}

// ── Constants ──────────────────────────────────────────────────────────────

const SAFETY_LINES: Record<string, string> = {
  crisis:
    "It sounds like you may be carrying something very heavy right now. You don't have to do that alone — and you deserve support from a person, today.",
  bereavement:
    "Losing someone — especially to suicide — is one of the hardest things a person can carry. Support is here if you'd like it.",
  professional_referral:
    "What you're describing is worth talking through with someone trained to help. Here's a gentle place to start.",
};

// ── Main entry ─────────────────────────────────────────────────────────────

export function initBtiRoom(opts: BtiRoomOptions): void {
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

  // ── Global counter ─────────────────────────────────────────────────────
  function globalCounter(mode: BtiMode | null): number {
    if (!mode) return 0;
    const p1done = phase1Idx;
    const p2done = phase2Idx;
    const p3done = phase3Idx;
    return p1done + (mode === 'complete' ? p2done + p3done : 0);
  }

  function totalItems(mode: BtiMode | null): number {
    if (!mode) return 0;
    return mode === 'complete' ? TOTAL_COMPLETE : TOTAL_PHASE1;
  }

  function counterText(mode: BtiMode | null): string {
    if (!mode) return '—';
    const done = globalCounter(mode);
    const total = totalItems(mode);
    return `${done} of ${total}`;
  }

  // ── Intake state ───────────────────────────────────────────────────────
  let btiMode: BtiMode | null = null;
  let phase1Answers: BtiAnswers = {};
  let phase1Idx = 0;
  let phase2Answers: BtiAnswers = {};
  let phase2Idx = 0;
  let phase3Answers: BtiAnswers = {};
  let phase3Idx = 0;
  let phase4Domains: string[] = [];
  let phase4Ratings: Array<{ domain: string; nourishing?: number; constraining?: number }> = [];
  let phase4DomainIdx = 0;
  let phase4ItemKeyIdx = 0;
  let sessionId: string | null = null;
  let saving = false;
  let paused = false;
  // Pre-report bounded chat state (§A safety spec)
  let preReportTurns = 0;
  let preReportHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  let postTurns = 0;
  let postHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  const MAX_POST_TURNS = 3;
  let sessionFacts: BtiSessionFact[] = [];
  let reflectedMessageShown = false;
  let llmAvailable = !!opts.llm;
  let btiResult: BtiResult | null = null;
  const seenKbEntries = new Set<string>();
  let currentPhaseId = 'phase1_patterns';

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
      const ref = last.resume_ref;
      const phase = ref.phase ?? 'mode_choice';
      const mode = ref.mode ?? null;

      const preReportTurnsStored = (ref.pre_report_chat ?? []).filter((t) => t.role === 'user').length;
      const atPhase =
        phase === 'mode_choice' ? 'mode selection' :
        phase === 'phase1' ? `Phase 1, item ${Math.min((ref.phase1_idx ?? 0) + 1, TOTAL_PHASE1)}` :
        phase === 'phase2' ? `Phase 2, item ${Math.min((ref.phase2_idx ?? 0) + 1, TOTAL_PHASE2)}` :
        phase === 'phase3' ? `Phase 3, item ${Math.min((ref.phase3_idx ?? 0) + 1, TOTAL_PHASE3)}` :
        phase === 'phase4_select' ? 'Phase 4 domain selection' :
        phase === 'phase4_rate' ? 'Phase 4 ratings' :
        phase === 'pre_report_chat' ? `sharing context before the reflection (${preReportTurnsStored} ${preReportTurnsStored === 1 ? 'turn' : 'turns'})` :
        phase;

      void selene(
        `<p>Welcome back. You were partway through the Beyond Tribes module — <b>${atPhase}</b>.</p><p>Continue where you left off, or start fresh?</p>`,
      );
      clearDock();
      dockButton('Continue', () => {
        userSays('Continue');
        clearDock();
        sessionId = last.id;
        btiMode = mode;
        phase1Answers = { ...(ref.phase1_answers ?? {}) };
        phase1Idx = ref.phase1_idx ?? 0;
        phase2Answers = { ...(ref.phase2_answers ?? {}) };
        phase2Idx = ref.phase2_idx ?? 0;
        phase3Answers = { ...(ref.phase3_answers ?? {}) };
        phase3Idx = ref.phase3_idx ?? 0;
        phase4Domains = [...(ref.phase4_domains ?? [])];
        phase4Ratings = (ref.phase4_ratings ?? []).map((r) => ({ ...r }));
        phase4DomainIdx = ref.phase4_domain_idx ?? 0;
        phase4ItemKeyIdx = ref.phase4_item_key_idx ?? 0;

        if (phase !== 'mode_choice' && phase !== 'phase1') seenKbEntries.add('phase1_patterns:phase_start');
        if (phase !== 'phase3' && phase !== 'phase4_select' && phase !== 'phase4_rate') {
          seenKbEntries.add('phase3_capacity:phase_start');
        }

        // Restore facts and mark section-break boundaries already passed
        sessionFacts = [...(ref.facts ?? [])];
        const p1i = ref.phase1_idx ?? 0;
        if (p1i >= 8)  seenKbEntries.add('sb:category_exchange');
        if (p1i >= 15) seenKbEntries.add('sb:exchange_relational');
        if (p1i >= 23) seenKbEntries.add('sb:relational_autonomous');
        if (phase === 'phase2' || phase === 'phase3' || phase === 'phase4_select' || phase === 'phase4_rate' || phase === 'pre_report_chat') {
          seenKbEntries.add('sb:category_exchange');
          seenKbEntries.add('sb:exchange_relational');
          seenKbEntries.add('sb:relational_autonomous');
          seenKbEntries.add('sb:autonomous_mechanisms');
        }
        if (phase === 'phase3' || phase === 'phase4_select' || phase === 'phase4_rate' || phase === 'pre_report_chat') {
          seenKbEntries.add('sb:mechanisms_capacity');
        }
        if (phase === 'phase4_select' || phase === 'phase4_rate' || phase === 'pre_report_chat') {
          seenKbEntries.add('sb:capacity_domains');
        }

        const p = mode ? `${mode === 'quick' ? 'Quick' : 'Complete'} — ${atPhase}` : atPhase;
        setProgress(p, 'In progress');
        enableExplore(currentPhaseId);

        if (phase === 'mode_choice' || !phase) {
          runModeChoice();
        } else if (phase === 'phase1') {
          currentPhaseId = 'phase1_patterns';
          setBlockNote(`Phase 1 — ${PHASE1.title}`);
          enableExplore('phase1_patterns');
          askPhase1Item();
        } else if (phase === 'phase2') {
          currentPhaseId = 'phase2_mechanisms';
          setBlockNote(`Phase 2 — ${PHASE2.title}`);
          enableExplore('phase2_mechanisms');
          askPhase2Item();
        } else if (phase === 'phase3') {
          currentPhaseId = 'phase3_capacity';
          setBlockNote(`Phase 3 — ${PHASE3.title}`);
          enableExplore('phase3_capacity');
          askPhase3Item();
        } else if (phase === 'phase4_select') {
          currentPhaseId = 'phase1_patterns';
          runPhase4Select();
        } else if (phase === 'phase4_rate') {
          currentPhaseId = 'phase1_patterns';
          askPhase4Rate(phase4DomainIdx, phase4ItemKeyIdx);
        } else if (phase === 'pre_report_chat') {
          preReportHistory = [...(ref.pre_report_chat ?? [])];
          preReportTurns = preReportTurnsStored;
          setProgress('Conversation', 'In progress');
          void selene(`<p>Welcome back — continuing our conversation before the reflection.</p>`, 320);
          void chain.then(() => promptPreReportTurn(() => showResults()));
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
      let storedRendered = false;
      addViewReflectionBtn(() => {
        if (storedRendered) {
          const el = convoEl.querySelector('.report');
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          return;
        }
        userSays('Show my reflection');
        clearDock();
        storedRendered = true;
        renderStored(last as unknown as Record<string, unknown>);
      });
      void selene(
        `<p>Welcome back. Your Beyond Tribes reflection from <b>${esc(dateText)}</b> is saved.</p>`,
      );
      clearDock();
      dockButton('Show my reflection', () => {
        userSays('Show my reflection');
        clearDock();
        storedRendered = true;
        renderStored(last as unknown as Record<string, unknown>);
      });
      return;
    }

    await startIntake(false);
  }

  function renderStored(row: Record<string, unknown>) {
    const scores = (row.phase1_scores as Record<string, number>) ?? {};
    const notTypes = getReportFramingEntry();

    const phase1: Phase1Scores = {
      category:   scores.category   ?? 0,
      relational: scores.relational ?? 0,
      exchange:   scores.exchange   ?? 0,
      autonomous: scores.autonomous ?? 0,
    };

    const reconstructed: BtiResult = {
      mode: (row.mode as BtiMode) ?? 'quick',
      phase1,
      phase2_top: (row.phase2_top as Array<{ facet: string; score: number }>) ?? null,
      phase2_all: null,
      phase3_answers: row.phase3_summary
        ? (JSON.parse(row.phase3_summary as string) as BtiAnswers)
        : null,
      phase4: (row.phase4_ratings as BtiDomainRating[]) ?? null,
      engine_version: BTI_ENGINE_VERSION,
    };
    const summaryHtml = renderProse(btiBoundedSummary(reconstructed));

    const dimOrder = ['category', 'relational', 'exchange', 'autonomous'] as const;
    const barsHtml = dimOrder.map((d) => {
      const w = Math.round(phase1[d] * 100);
      return `<div style="display:grid;grid-template-columns:6.5rem 1fr 2.8rem;gap:0.18rem 0.5rem;align-items:center;margin:0.25rem 0">
        <span style="font-size:0.88em">${esc(getDimLabel(d))}</span>
        <div style="background:var(--report-bar-bg,rgba(0,0,0,0.10));border-radius:3px;height:8px;overflow:hidden">
          <div style="background:var(--accent,#5b6af5);border-radius:3px;height:8px;width:${w}%"></div>
        </div>
        <span style="font-size:0.82em;text-align:right;color:var(--text-2,#666)">${w}%</span>
      </div>`;
    }).join('');

    const { motifs, fallback, topDimension } = deriveMotifs(phase1);
    let motifHtml = '';
    if (!fallback) {
      const labels = motifs.map((m) => `${m.motifLabel} (${m.strength})`).join(' · ');
      motifHtml = `<p style="margin-top:0.5rem"><b>Configuration: ${esc(labels)}</b></p>`;
      if (motifs.length === 2) {
        const blend = getBlendNote(motifs[0].dimension, motifs[1].dimension);
        if (blend) motifHtml += `<p class="note" style="margin-top:0.25rem">${esc(blend)}</p>`;
      }
    } else {
      motifHtml = `<p style="margin-top:0.5rem" class="note">Mixed profile — no single configuration threshold reached. Closest lean: ${esc(getDimLabel(topDimension))}.</p>`;
    }

    void selene(
      `<div class="report">
        <p class="report__band">Beyond Tribes (BTI)</p>
        ${notTypes ? `<p class="note" style="margin-bottom:0.6rem">${esc(notTypes.short)}</p>` : ''}
        <div class="report__sub">
          <p class="report__section-head"><b>Belonging dimensions</b></p>
          ${barsHtml}
          ${motifHtml}
        </div>
        <p class="note">${esc(GLOBAL_CLAIM_BOUNDARY)}</p>
      </div>${summaryHtml}`,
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
    btiMode = null;
    phase1Answers = {};
    phase1Idx = 0;
    phase2Answers = {};
    phase2Idx = 0;
    phase3Answers = {};
    phase3Idx = 0;
    phase4Domains = [];
    phase4Ratings = [];
    phase4DomainIdx = 0;
    phase4ItemKeyIdx = 0;
    sessionId = null;
    paused = false;
    preReportTurns = 0;
    preReportHistory = [];
    postTurns = 0;
    postHistory = [];
    sessionFacts = [];
    reflectedMessageShown = false;
    btiResult = null;
    seenKbEntries.clear();
    currentPhaseId = 'phase1_patterns';
    convoEl.innerHTML = '';
    chain = Promise.resolve();
    setProgress('—', 'Not started');
    setBlockNote('Mode selection → Phase 1 — bonding patterns');
    if (exploreBtn) exploreBtn.disabled = true;

    // Module intro + bti-intro KB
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
      runModeChoice();
    });
  }

  // ── Mode choice ────────────────────────────────────────────────────────
  function runModeChoice() {
    void selene(
      `<p>Before we start — would you like to explore just the core patterns, or go deeper?</p>` +
      `<p><b>Quick (32 statements)</b> — your four bonding patterns.</p>` +
      `<p><b>Complete (54 statements)</b> — patterns + how you bond + relational capacity.</p>`,
      380,
    );
    clearDock();
    void chain.then(() => {
      dockButton('Quick — patterns only', () => {
        userSays('Quick — patterns only');
        clearDock();
        btiMode = 'quick';
        persistProgress('phase1');
        runPhase1Start();
      });
      dockButton('Complete — all three phases', () => {
        userSays('Complete — all three phases');
        clearDock();
        btiMode = 'complete';
        persistProgress('phase1');
        runPhase1Start();
      });
    });
  }

  // ── Phase 1 ────────────────────────────────────────────────────────────
  function runPhase1Start() {
    currentPhaseId = 'phase1_patterns';
    setBlockNote(`Phase 1 — ${PHASE1.title}`);
    enableExplore('phase1_patterns');

    // bti-four-patterns KB interstitial
    if (!seenKbEntries.has('phase1_patterns:phase_start')) {
      seenKbEntries.add('phase1_patterns:phase_start');
      const entry = getPhaseStartEntry('phase1_patterns');
      if (entry) {
        void selene(
          `<p><b>${esc(entry.title)}</b></p><p>${esc(entry.short)}</p><p class="note">${esc(entry.claim_note)}</p>`,
          380,
        );
      }
    }
    void selene(`<p>${esc(PHASE1.intro)}</p>`, 320);
    askPhase1Item();
  }

  function askPhase1Item() {
    removeKeyHandler();
    if (phase1Idx >= TOTAL_PHASE1) {
      if (btiMode === 'complete') {
        // Boundary 4: Autonomous → Mechanisms
        if (!seenKbEntries.has('sb:autonomous_mechanisms')) {
          seenKbEntries.add('sb:autonomous_mechanisms');
          const entry = getSectionBreakEntry('autonomous_mechanisms');
          runSectionBreak(
            'autonomous_mechanisms',
            entry?.recap ?? 'That set was about Autonomous belonging — connection chosen, not required.',
            entry?.preview ?? 'Next: how you bond — the channels through which connection forms for you.',
            entry,
            () => runPhase2Start(),
          );
        } else {
          runPhase2Start();
        }
      } else {
        runPhase4Select();
      }
      return;
    }

    // Dimension-boundary interstitials at the start of each new block
    // Indices: Category(8) / Exchange(7) / Relational(8) / Autonomous(8) = 31 items
    // Boundaries fire at start of next block: 8, 15, 23
    type BoundaryDef = { id: string; boundary: string };
    const DIM_BOUNDARIES: Record<number, BoundaryDef> = {
      8:  { id: 'sb:category_exchange',    boundary: 'category_exchange' },
      15: { id: 'sb:exchange_relational',  boundary: 'exchange_relational' },
      23: { id: 'sb:relational_autonomous', boundary: 'relational_autonomous' },
    };
    const sb = DIM_BOUNDARIES[phase1Idx];
    if (sb && !seenKbEntries.has(sb.id)) {
      seenKbEntries.add(sb.id);
      const entry = getSectionBreakEntry(sb.boundary);
      runSectionBreak(
        sb.boundary,
        entry?.recap ?? '',
        entry?.preview ?? '',
        entry,
        () => askPhase1Item(),
      );
      return;
    }

    const item = PHASE1_ITEMS[phase1Idx];
    const global = phase1Idx + 1;
    const total = totalItems(btiMode);
    void selene(
      `<p class="msg__counter">${global} of ${total}</p><p class="msg__q">${esc(item.text)}</p>`,
      360,
    );
    clearDock();

    if (phase1Idx > 0) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        phase1Idx -= 1;
        delete phase1Answers[PHASE1_ITEMS[phase1Idx].id];
        askPhase1Item();
      }, true);
    }

    const row = document.createElement('div');
    row.className = 'likert';

    const recordAnswer = (val: number) => {
      removeKeyHandler();
      phase1Answers[item.id] = val;
      const label = SCALE_LABELS[String(val)] ?? String(val);
      userSays(label);
      void eduNote(item.id);
      phase1Idx += 1;
      setProgress(counterText(btiMode), 'In progress');
      persistProgress('phase1');
      askPhase1Item();
    };

    for (let val = 1; val <= 5; val++) {
      const btn = document.createElement('button');
      btn.className = 'likert__btn';
      btn.innerHTML = `<span class="likert__num">${val}</span><span class="likert__label">${esc(SCALE_LABELS[String(val)] ?? '')}</span>`;
      btn.onclick = () => recordAnswer(val);
      row.appendChild(btn);
    }
    dockEl.appendChild(row);
    attachKeyHandler(recordAnswer);
  }

  // ── Phase 2 — Mechanisms (Complete only) ──────────────────────────────
  function runPhase2Start() {
    currentPhaseId = 'phase2_mechanisms';
    setBlockNote(`Phase 2 — ${PHASE2.title}`);
    enableExplore('phase2_mechanisms');

    // No KB interstitial for phase2_mechanisms (no entry exists) — show phase intro directly
    void selene(
      `<p><b>${esc(PHASE2.title)}</b></p><p>${esc(PHASE2.intro)}</p>`,
      380,
    );
    askPhase2Item();
  }

  function askPhase2Item() {
    removeKeyHandler();
    if (phase2Idx >= TOTAL_PHASE2) {
      runPhase3Start();
      return;
    }

    const item = PHASE2_ITEMS[phase2Idx];
    const global = TOTAL_PHASE1 + phase2Idx + 1;
    const total = totalItems(btiMode);
    void selene(
      `<p class="msg__counter">${global} of ${total}</p><p class="msg__q">${esc(item.text)}</p>` +
      `<p class="note">1 = ${esc(MECHANISM_SCALE['1'] ?? '')} · 3 = ${esc(MECHANISM_SCALE['3'] ?? '')} · 5 = ${esc(MECHANISM_SCALE['5'] ?? '')}</p>`,
      360,
    );
    clearDock();

    if (phase2Idx > 0) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        phase2Idx -= 1;
        delete phase2Answers[PHASE2_ITEMS[phase2Idx].id];
        askPhase2Item();
      }, true);
    } else {
      // First item of phase2 → back to last item of phase1
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        phase1Idx = TOTAL_PHASE1 - 1;
        delete phase1Answers[PHASE1_ITEMS[phase1Idx].id];
        currentPhaseId = 'phase1_patterns';
        enableExplore('phase1_patterns');
        setBlockNote(`Phase 1 — ${PHASE1.title}`);
        askPhase1Item();
      }, true);
    }

    const row = document.createElement('div');
    row.className = 'likert';

    const recordAnswer = (val: number) => {
      removeKeyHandler();
      phase2Answers[item.id] = val;
      // Phase 2 anchor labels: 1 and 5 use override labels; 3 uses "Some bonding"; 2/4 bare numbers
      const label = MECHANISM_SCALE[String(val)] ?? String(val);
      userSays(label);
      void eduNote(item.id);
      phase2Idx += 1;
      setProgress(counterText(btiMode), 'In progress');
      persistProgress('phase2');
      askPhase2Item();
    };

    // Custom scale rendering: anchor labels on 1, 3, 5; bare number on 2, 4
    for (let val = 1; val <= 5; val++) {
      const anchorLabel = MECHANISM_SCALE[String(val)] ?? '';
      const btn = document.createElement('button');
      btn.className = 'likert__btn';
      btn.innerHTML = `<span class="likert__num">${val}</span><span class="likert__label">${esc(anchorLabel)}</span>`;
      btn.onclick = () => recordAnswer(val);
      row.appendChild(btn);
    }
    dockEl.appendChild(row);
    attachKeyHandler(recordAnswer);
  }

  // ── Phase 3 — Capacity (Complete only) ────────────────────────────────
  function runPhase3Start() {
    currentPhaseId = 'phase3_capacity';
    setBlockNote(`Phase 3 — ${PHASE3.title}`);
    enableExplore('phase3_capacity');

    // Boundary 5: Mechanisms → Capacity interstitial
    if (!seenKbEntries.has('sb:mechanisms_capacity')) {
      seenKbEntries.add('sb:mechanisms_capacity');
      const entry = getSectionBreakEntry('mechanisms_capacity');
      runSectionBreak(
        'mechanisms_capacity',
        entry?.recap ?? 'That set was about how connection forms — the channels and behaviours that build bonds.',
        entry?.preview ?? 'Next: relational capacity — how much connection you can hold, and at what depth and intensity.',
        entry,
        () => runPhase3Start(),
      );
      return;
    }

    // bti-capacity KB interstitial (mandatory at phase 3 start)
    if (!seenKbEntries.has('phase3_capacity:phase_start')) {
      seenKbEntries.add('phase3_capacity:phase_start');
      const entry = getPhaseStartEntry('phase3_capacity');
      if (entry) {
        void selene(
          `<p><b>${esc(entry.title)}</b></p><p>${esc(entry.short)}</p><p class="note">${esc(entry.claim_note)}</p>`,
          380,
        );
      }
    }
    void selene(`<p>${esc(PHASE3.intro)}</p>`, 320);
    askPhase3Item();
  }

  function askPhase3Item() {
    removeKeyHandler();
    if (phase3Idx >= TOTAL_PHASE3) {
      runPhase4Select();
      return;
    }

    const item = PHASE3_ITEMS[phase3Idx];
    const global = TOTAL_PHASE1 + TOTAL_PHASE2 + phase3Idx + 1;
    const total = totalItems(btiMode);
    void selene(
      `<p class="msg__counter">${global} of ${total}</p><p class="msg__q">${esc(item.text)}</p>`,
      360,
    );
    clearDock();

    if (phase3Idx > 0) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        phase3Idx -= 1;
        delete phase3Answers[PHASE3_ITEMS[phase3Idx].id];
        askPhase3Item();
      }, true);
    } else {
      // First item of phase3 → back to last item of phase2
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        phase2Idx = TOTAL_PHASE2 - 1;
        delete phase2Answers[PHASE2_ITEMS[phase2Idx].id];
        currentPhaseId = 'phase2_mechanisms';
        enableExplore('phase2_mechanisms');
        setBlockNote(`Phase 2 — ${PHASE2.title}`);
        askPhase2Item();
      }, true);
    }

    const row = document.createElement('div');
    row.className = 'likert';

    const recordAnswer = (val: number) => {
      removeKeyHandler();
      phase3Answers[item.id] = val;
      const label = SCALE_LABELS[String(val)] ?? String(val);
      userSays(label);
      void eduNote(item.id);
      phase3Idx += 1;
      setProgress(counterText(btiMode), 'In progress');
      persistProgress('phase3');
      askPhase3Item();
    };

    for (let val = 1; val <= 5; val++) {
      const btn = document.createElement('button');
      btn.className = 'likert__btn';
      btn.innerHTML = `<span class="likert__num">${val}</span><span class="likert__label">${esc(SCALE_LABELS[String(val)] ?? '')}</span>`;
      btn.onclick = () => recordAnswer(val);
      row.appendChild(btn);
    }
    dockEl.appendChild(row);
    attachKeyHandler(recordAnswer);
  }

  // ── Phase 4 — Optional domain reflection ──────────────────────────────
  function runPhase4Select() {
    removeKeyHandler();
    currentPhaseId = 'phase1_patterns';
    setBlockNote('Phase 4 (optional) — belonging across your life');
    enableExplore('phase1_patterns');

    // Boundary 6: define-it prompt before domain grid (fires once, both modes)
    if (!seenKbEntries.has('sb:capacity_domains')) {
      seenKbEntries.add('sb:capacity_domains');
      // In Complete mode, show recap+preview first
      if (btiMode === 'complete') {
        void selene(
          `<p class="note">That set was about relational capacity — how much connection you can hold and at what depth.</p>` +
          `<p>One last optional layer before the reflection.</p>`,
          320,
        );
      }
      void selene(
        `<p>Before we look at specific areas of your life — in your own words, what do you think is the difference between belonging that <em>nourishes</em> you and belonging that <em>constrains</em> you?</p>`,
        360,
      );
      void chain.then(() => {
        clearDock();
        const ta = document.createElement('textarea');
        ta.className = 'narrative-input';
        ta.rows = 2;
        ta.placeholder = 'What do you think…';
        ta.maxLength = 500;
        dockEl.appendChild(ta);

        const DEFINE_IT_ACKS = [
          'Thanks — that\'s a thoughtful way to put it.',
          'Worth holding onto as you go through these.',
          'That\'s the distinction this section explores.',
        ];
        const DEFINE_IT_KB_LINE = 'One thing the research makes clear: nourishing and constraining can both be high in the same bond — they\'re not two ends of one slider.';

        const send = dockButton('Share a thought', () => {
          const msg = ta.value.trim();
          if (!msg) { clearDock(); runPhase4Chips(); return; }
          send.disabled = true;
          ta.disabled = true;
          userSays(msg);
          void (async () => {
            if (opts.gate) {
              try {
                const g = await opts.gate(msg);
                if (g.route === 'safety') { safetyPause(g.variant); return; }
              } catch { /* gate unreachable */ }
            }
            sessionFacts.push({
              id: `define-it-${Date.now()}`,
              source: 'BTI/boundary/capacity_domains',
              tag: 'engagement_note',
              text: msg,
              ts: new Date().toISOString(),
              wall1_passed: true,
              personal: false,
              scored: false,
            });
            const ack = DEFINE_IT_ACKS[sessionFacts.length % DEFINE_IT_ACKS.length]!;
            void selene(`<p>${esc(ack)}</p><p class="note">${esc(DEFINE_IT_KB_LINE)}</p>`, 300);
            void chain.then(() => { clearDock(); runPhase4Chips(); });
          })();
        });
        ta.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send.click();
        });
        dockButton('Skip', () => { clearDock(); runPhase4Chips(); }, true);
      });
      return;
    }

    runPhase4Chips();
  }

  function runPhase4Chips() {
    void selene(
      `<p>If you'd like your reflection to include a note on which areas of your life feel nourishing versus draining right now, pick the ones that feel relevant below. If you skip, your reflection covers your bonding patterns only. Both are complete — it depends on how much context you want to add.</p>` +
      `<p class="note">Each selected area gets two quick ratings. Both can be high — they're not opposites.</p>`,
      400,
    );

    clearDock();
    void chain.then(() => {
      const container = document.createElement('div');
      container.className = 'ctx-elicit';

      // Domain chips (fixed list, no custom)
      const chipRow = document.createElement('div');
      chipRow.className = 'chips';
      container.appendChild(chipRow);

      const selected: string[] = [...phase4Domains];

      for (const domain of DOMAIN_OPTIONS) {
        const chip = document.createElement('button');
        chip.className = 'chip' + (selected.includes(domain) ? ' chip--active' : '');
        chip.type = 'button';
        chip.textContent = domain;
        chip.onclick = () => {
          const i = selected.indexOf(domain);
          if (i >= 0) { selected.splice(i, 1); chip.classList.remove('chip--active'); }
          else { selected.push(domain); chip.classList.add('chip--active'); }
        };
        chipRow.appendChild(chip);
      }

      // Continue button
      const continueBtn = document.createElement('button');
      continueBtn.type = 'button';
      continueBtn.className = 'dock-btn';
      continueBtn.textContent = 'Rate my selected areas →';
      continueBtn.onclick = () => {
        if (!selected.length) return;
        clearDock();
        phase4Domains = [...selected];
        phase4Ratings = phase4Domains.map((domain) => {
          const existing = phase4Ratings.find((r) => r.domain === domain);
          return existing ?? { domain };
        });
        phase4DomainIdx = 0;
        phase4ItemKeyIdx = 0;
        userSays(`Areas to reflect on: ${selected.join(', ')}`);
        persistProgress('phase4_rate');
        setBlockNote(`Phase 4 — rating ${phase4Domains.length} areas`);
        askPhase4Rate(0, 0);
      };
      container.appendChild(continueBtn);

      // Skip button
      const skipBtn = document.createElement('button');
      skipBtn.type = 'button';
      skipBtn.className = 'dock-btn dock-btn--ghost';
      skipBtn.textContent = 'Skip this section';
      skipBtn.onclick = () => {
        userSays('Skipping optional section');
        clearDock();
        phase4Domains = [];
        phase4Ratings = [];
        preReportChat(() => showResults());
      };
      container.appendChild(skipBtn);

      dockEl.appendChild(container);
    });
  }

  function askPhase4DomainText(domain: string, domainIdx: number, nextFn: () => void) {
    void selene(
      `<p>If you'd like to say more about <b>${esc(domain)}</b>: what does belonging here give you, and what does it ask of you?</p>`,
      320,
    );
    void chain.then(() => {
      clearDock();
      const ta = document.createElement('textarea');
      ta.className = 'narrative-input';
      ta.rows = 2;
      ta.placeholder = 'What it gives / what it asks…';
      ta.maxLength = 500;
      dockEl.appendChild(ta);

      const send = dockButton('Add to reflection', () => {
        const msg = ta.value.trim();
        if (!msg) { clearDock(); nextFn(); return; }
        send.disabled = true;
        ta.disabled = true;
        userSays(msg);
        void (async () => {
          if (opts.gate) {
            try {
              const g = await opts.gate(msg);
              if (g.route === 'safety') { safetyPause(g.variant); return; }
            } catch { /* gate unreachable */ }
          }
          sessionFacts.push({
            id: `domain-${domainIdx}-${Date.now()}`,
            source: `BTI/domains/${domain}`,
            tag: 'gift_cost',
            text: msg,
            ts: new Date().toISOString(),
            wall1_passed: true,
            personal: true,
            scored: false,
          });
          persistProgress('phase4_rate');
          clearDock();
          nextFn();
        })();
      });
      ta.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send.click();
      });
      dockButton('Skip', () => { clearDock(); nextFn(); }, true);
    });
  }

  function askPhase4Rate(domainIdx: number, itemKeyIdx: number) {
    removeKeyHandler();

    if (domainIdx >= phase4Domains.length) {
      preReportChat(() => showResults());
      return;
    }

    const domain = phase4Domains[domainIdx];
    const item = PER_DOMAIN_ITEMS[itemKeyIdx];
    phase4DomainIdx = domainIdx;
    phase4ItemKeyIdx = itemKeyIdx;

    void selene(
      `<p class="msg__counter">${esc(domain)}</p>` +
      (itemKeyIdx === 0 ? `<p class="note">These aren't opposites — a bond can be both at once.</p>` : '') +
      `<p class="msg__q">${esc(item.text)}</p>` +
      `<p class="note">1 = ${esc(item.low)} · 5 = ${esc(item.high)}</p>`,
      360,
    );
    clearDock();

    const hasPrev = domainIdx > 0 || itemKeyIdx > 0;
    if (hasPrev) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        let prevDomain = domainIdx;
        let prevKey = itemKeyIdx - 1;
        if (prevKey < 0) {
          prevDomain -= 1;
          prevKey = PER_DOMAIN_ITEMS.length - 1;
        }
        if (prevDomain >= 0 && phase4Ratings[prevDomain]) {
          const rk = PER_DOMAIN_ITEMS[prevKey].key;
          delete (phase4Ratings[prevDomain] as Record<string, unknown>)[rk];
        }
        askPhase4Rate(prevDomain, prevKey);
      }, true);
    } else {
      // First item of first domain → back to domain selection
      dockButton('← Change areas', () => {
        removeKeyHandler();
        clearDock();
        runPhase4Select();
      }, true);
    }

    const row = document.createElement('div');
    row.className = 'likert';

    const recordRating = (val: number) => {
      removeKeyHandler();
      if (!phase4Ratings[domainIdx]) phase4Ratings[domainIdx] = { domain };
      (phase4Ratings[domainIdx] as Record<string, unknown>)[item.key] = val;
      const label = val === 1 ? item.low : val === 5 ? item.high : String(val);
      userSays(label);

      const nextKey = itemKeyIdx + 1;
      if (nextKey >= PER_DOMAIN_ITEMS.length) {
        persistProgress('phase4_rate');
        askPhase4DomainText(domain, domainIdx, () => askPhase4Rate(domainIdx + 1, 0));
      } else {
        persistProgress('phase4_rate');
        askPhase4Rate(domainIdx, nextKey);
      }
    };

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
  function persistProgress(phase: BtiResumeRef['phase']) {
    if (saving && opts.persist && sessionId) {
      const ref: BtiResumeRef = {
        mode: btiMode,
        phase,
        phase1_idx: phase1Idx,
        phase1_answers: { ...phase1Answers },
        phase2_idx: phase2Idx,
        phase2_answers: { ...phase2Answers },
        phase3_idx: phase3Idx,
        phase3_answers: { ...phase3Answers },
        phase4_domains: [...phase4Domains],
        phase4_ratings: phase4Ratings.map((r) => ({ ...r })),
        phase4_domain_idx: phase4DomainIdx,
        phase4_item_key_idx: phase4ItemKeyIdx,
        ...(preReportHistory.length ? { pre_report_chat: [...preReportHistory] } : {}),
        ...(sessionFacts.length ? { facts: [...sessionFacts] } : {}),
      };
      void opts.persist.saveProgress(sessionId, ref);
    }
  }

  // ── Results ────────────────────────────────────────────────────────────
  function showResults() {
    removeKeyHandler();

    // Build completed domain ratings (only those with both keys)
    const completedRatings: BtiDomainRating[] = phase4Ratings
      .filter((r) => r.nourishing !== undefined && r.constraining !== undefined)
      .map((r) => ({
        domain: r.domain,
        nourishing: r.nourishing as number,
        constraining: r.constraining as number,
      }));

    let result: BtiResult;
    try {
      result = scoreBti(
        btiMode ?? 'quick',
        phase1Answers,
        phase2Answers,
        phase3Answers,
        completedRatings,
      );
      btiResult = result;
    } catch {
      void selene(`<p>Something went wrong computing that. Let's start over.</p>`);
      offerEnd();
      return;
    }

    setProgress('Complete', 'Complete (this session)');
    setBlockNote('Reflection');

    renderReportCard(result);

    const summary = btiBoundedSummary(result);
    void selene(renderProse(summary), 420);

    for (const fu of selectFollowups(result)) {
      void selene(`<p class="msg__q">${esc(fu.question)}</p>`, 400);
    }

    if (opts.persist && saving && sessionId) {
      void opts.persist.complete(
        sessionId, result, summary,
        sessionFacts.filter((f) => f.personal),
        preReportHistory.slice(),
      ).then(() => {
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

  function renderReportCard(result: BtiResult) {
    const { phase1: p1, phase2_top, mode } = result;
    const notTypes = getReportFramingEntry();

    const dimOrder = ['category', 'relational', 'exchange', 'autonomous'] as const;
    const barsHtml = dimOrder.map((d) => {
      const w = Math.round(p1[d] * 100);
      return `<div style="display:grid;grid-template-columns:6.5rem 1fr 2.8rem;gap:0.18rem 0.5rem;align-items:center;margin:0.25rem 0">
        <span style="font-size:0.88em">${esc(getDimLabel(d))}</span>
        <div style="background:var(--report-bar-bg,rgba(0,0,0,0.10));border-radius:3px;height:8px;overflow:hidden">
          <div style="background:var(--accent,#5b6af5);border-radius:3px;height:8px;width:${w}%"></div>
        </div>
        <span style="font-size:0.82em;text-align:right;color:var(--text-2,#666)">${w}%</span>
      </div>`;
    }).join('');

    const { motifs, fallback, topDimension } = deriveMotifs(p1);
    let motifHtml = '';
    if (!fallback) {
      const labels = motifs.map((m) => `${m.motifLabel} (${m.strength})`).join(' · ');
      motifHtml = `<p style="margin-top:0.5rem"><b>Configuration: ${esc(labels)}</b></p>`;
      if (motifs.length === 2) {
        const blend = getBlendNote(motifs[0].dimension, motifs[1].dimension);
        if (blend) motifHtml += `<p class="note" style="margin-top:0.25rem">${esc(blend)}</p>`;
      }
    } else {
      motifHtml = `<p style="margin-top:0.5rem" class="note">Mixed profile — no single configuration threshold reached. Closest lean: ${esc(getDimLabel(topDimension))}.</p>`;
    }

    const mechanismsHtml =
      phase2_top && phase2_top.length > 0
        ? `<div class="report__sub" style="margin-top:0.75rem">
             <p class="report__section-head"><b>How you bond — strongest channels</b></p>
             ${phase2_top.map((m) => `<p><b>${esc(getFacetLabel(m.facet))}</b></p>`).join('')}
           </div>`
        : '';

    void selene(
      `<div class="report">
        <p class="report__band">Beyond Tribes (BTI) — ${mode === 'complete' ? 'Complete' : 'Quick'}</p>
        ${notTypes ? `<p class="note" style="margin-bottom:0.6rem">${esc(notTypes.short)}</p>` : ''}
        <div class="report__sub">
          <p class="report__section-head"><b>Belonging dimensions</b></p>
          ${barsHtml}
          ${motifHtml}
        </div>
        ${mechanismsHtml}
        <p class="note">${esc(GLOBAL_CLAIM_BOUNDARY)}</p>
        <p class="note" style="margin-top:0.6rem"><b>Big Five context:</b> ${esc(BIG_FIVE_NOTE)}</p>
      </div>`,
      700,
    );
  }

  // ── Post-reflection chat (3 turns, end-of-module) ─────────────────────
  function startPostChat() {
    if (!opts.llm || !llmAvailable || paused) { endControls(); return; }
    void selene(
      '<p>Now that you\'ve seen your Bonding reflection — is there anything about your patterns or how you connect that you\'d like to explore further? You have up to three turns, or you can head to the dashboard.</p>',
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
    ta.placeholder = 'What would you like to explore…';
    ta.maxLength = 1500;
    dockEl.appendChild(ta);
    const turnsLeft = MAX_POST_TURNS - postTurns;
    const send = dockButton(
      `Continue${turnsLeft < MAX_POST_TURNS ? ` (${turnsLeft} turn${turnsLeft === 1 ? '' : 's'} left)` : ''} →`,
      () => {
        const msg = ta.value.trim();
        if (!msg) { ta.focus(); return; }
        send.disabled = true;
        ta.disabled = true;
        userSays(msg);
        void handlePostTurn(msg);
      },
    );
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send.click();
    });
    const dash = document.createElement('a');
    dash.className = 'dock-btn dock-btn--ghost';
    dash.href = '/dashboard';
    dash.textContent = 'Exit to dashboard';
    dockEl.appendChild(dash);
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
          '<p class="note">That\'s our three turns — I hope something there was useful. Your reflection is saved whenever you\'re ready to head back.</p>',
          280,
        );
        void chain.then(() => lockPostChat());
      });
    } else {
      void chain.then(() => promptPostTurn());
    }
  }

  function lockPostChat() {
    if (paused) return;
    clearDock();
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

  // ── Pre-report bounded chat (§A safety spec) ──────────────────────────
  const MAX_PRE_TURNS = 3;

  function preReportChat(onDone: () => void) {
    if (!opts.llm || !llmAvailable || paused) { onDone(); return; }
    const openerText =
      `One thing worth knowing: your bonding patterns here connect to your other reflections — how flexibly you show up across settings, how you navigate conflict, what tends to loop through your mind. Together they build a picture richer than any single score.\n\n` +
      `Before I put together your Bonding reflection: is there a relationship in your life right now — or a recurring pattern across relationships — that's been on your mind? What makes closeness feel possible or difficult in it?`;
    void selene(
      `<p>One thing worth knowing: your bonding patterns here connect to your other reflections — how flexibly you show up across settings, how you navigate conflict, what tends to loop through your mind. Together they build a picture richer than any single score.</p>` +
      `<p>Before I put together your Bonding reflection: is there a relationship in your life right now — or a recurring pattern across relationships — that's been on your mind? What makes closeness feel possible or difficult in it?</p>`,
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
    ta.placeholder = 'What comes to mind about closeness or connection…';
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
    const phaseId = currentPhaseId;
    const entries = getOnDemandEntries(phaseId).filter((e) => !seenKbEntries.has(e.id));
    if (entries.length) {
      dockButton('Explore the science', () =>
        openExplorePanel(phaseId, onAfterExplore ?? (() => endControls())));
    }
  }

  // ── Section-break interstitial ─────────────────────────────────────────
  function runSectionBreak(
    id: string,
    recap: string,
    preview: string,
    entry: BtiKbEntry | undefined,
    nextFn: () => void,
  ) {
    void selene(
      `<p class="note">${esc(recap)}</p><p>${esc(preview)}</p>`,
      320,
    );

    if (!entry || (!entry.element_type)) {
      void chain.then(() => {
        clearDock();
        dockButton('Continue →', () => { clearDock(); nextFn(); });
      });
      return;
    }

    if (entry.element_type === 'trivia') {
      void chain.then(() => {
        void selene(
          `<p><b>Curious?</b> ${esc(entry.short)}</p>` +
          `<p>${esc(entry.paragraph)}</p>` +
          (entry.references.length
            ? `<p class="note">${entry.references.map((r) => esc(r)).join(' · ')}</p>`
            : '') +
          (entry.claim_note ? `<p class="note">${esc(entry.claim_note)}</p>` : ''),
          380,
        );
        void chain.then(() => {
          clearDock();
          dockButton('Carry on →', () => { clearDock(); nextFn(); });
        });
      });
      return;
    }

    if (entry.element_type === 'question' && entry.question_text) {
      void chain.then(() => {
        void selene(
          `<p class="msg__q">Not about you — just curious: ${esc(entry.question_text!)}</p>`,
          300,
        );
        void chain.then(() => {
          clearDock();
          const ta = document.createElement('textarea');
          ta.className = 'narrative-input';
          ta.rows = 2;
          ta.placeholder = 'What do you think…';
          ta.maxLength = 500;
          dockEl.appendChild(ta);

          const submit = dockButton('Share a thought', () => {
            const msg = ta.value.trim();
            if (!msg) { clearDock(); nextFn(); return; }
            submit.disabled = true;
            ta.disabled = true;
            userSays(msg);
            void (async () => {
              if (opts.gate) {
                try {
                  const g = await opts.gate(msg);
                  if (g.route === 'safety') { safetyPause(g.variant); return; }
                } catch { /* gate unreachable */ }
              }
              sessionFacts.push({
                id: `sb-${id}-${Date.now()}`,
                source: `BTI/boundary/${id}`,
                tag: 'engagement_note',
                text: msg,
                ts: new Date().toISOString(),
                wall1_passed: true,
                personal: false,
                scored: false,
              });
              if (entry.question_ack) {
                void selene(`<p>${esc(entry.question_ack)}</p>`, 260);
                void chain.then(() => { clearDock(); nextFn(); });
              } else {
                clearDock();
                nextFn();
              }
            })();
          });
          ta.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit.click();
          });
          dockButton('Skip', () => { clearDock(); nextFn(); }, true);
        });
      });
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

  function presentKbEntry(entry: BtiKbEntry, onClose: () => void) {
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
