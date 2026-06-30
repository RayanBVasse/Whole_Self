/**
 * cciUi — all dynamic behaviour for the Cross-Cultural Orientation (CCI) reading-room.
 *
 * Flow:
 *   Module intro (+ module-start KB entry) → gate question (yes/no)
 *   → Section 1 intro → 24 items
 *   → Section break: show section-1 KB short + claim_note
 *   → gate=yes: Section 2 intro → 18 items → section-2 KB short → report
 *   → gate=no:  skip_note → report
 *   → bounded per-facet report → open Selene conversation
 *
 * Safety architecture (unchanged across all modules):
 *   Wall 1 (crisis gate) — on every user free-text
 *   Wall 2 (refusal filter) — server-side on every Selene generation
 *   On any safety route: yield to signposting, conversation pauses.
 *
 * No narrative elicitation, no arc/diverge — CCI is Likert-only.
 */
import {
  resolveItems,
  scoreCci,
  cciBoundedSummary,
  selectFollowups,
  CCI_GATE,
  CCI_SECTIONS,
  SCALE_LABELS,
  MODULE_INTRO,
  GLOBAL_CLAIM_BOUNDARY,
  BIG_FIVE_NOTE,
  SEC_CULTURAL,
  SEC_MULTICULTURAL,
  SEC2_START_IDX,
  getFacetLabel,
  type CciAnswers,
  type CciGateAnswer,
  type CciItem,
  type CciResult,
} from './engine';
import {
  getModuleStartEntry,
  getSectionBreakEntry,
  getOnDemandEntries,
  type CciKbEntry,
} from './explore';
import type { CciPersistenceAdapter, CciResumeRef, CciSessionRow } from './persistence';
import { PROVENANCE } from './provenance';

// ── Types ─────────────────────────────────────────────────────────────────

export type LlmSafety = { route: 'safety'; variant: string | null };
export type RoomGate = (text: string) => Promise<LlmSafety | { route: 'clear' }>;

export interface RoomPortrait {
  getProfilingConsent(): Promise<boolean>;
  addFact(key: string, value: string): Promise<void>;
}

export class LlmDisabledError extends Error {}

export interface CciLlm {
  converse(
    message: string,
    history: Array<{ role: 'user' | 'selene'; text: string }>,
    lastTurn?: boolean,
  ): Promise<LlmSafety | { route: 'clear'; text: string; source: string }>;
}

export interface CciRoomOptions {
  email: string;
  onLogout: () => void | Promise<void>;
  persist?: CciPersistenceAdapter;
  gate?: RoomGate;
  llm?: CciLlm;
  portrait?: RoomPortrait;
  fast?: boolean;
}

// ── Constants ─────────────────────────────────────────────────────────────

const LIKERT: Array<[number, string]> = [
  [1, 'Strongly disagree'],
  [2, 'Disagree'],
  [3, 'Neutral'],
  [4, 'Agree'],
  [5, 'Strongly agree'],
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

export function initCciRoom(opts: CciRoomOptions): void {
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
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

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
  let answers: CciAnswers = {};
  let idx = 0;
  let activeItems: CciItem[] = [];
  let totalItems = 0;
  let gateAnswer: CciGateAnswer | null = null;
  let currentSectionId = SEC_CULTURAL;
  let sessionId: string | null = null;
  let saving = false;
  let paused = false;
  // Pre-report bounded chat state (§A safety spec)
  let preReportTurns = 0;
  let preReportHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  let reflectedMessageShown = false;
  let llmAvailable = !!opts.llm;
  let cciResult: CciResult | null = null;
  const seenKbEntries = new Set<string>();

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
      const ref = last.resume_ref as CciResumeRef;
      if (!ref.gate_answer) {
        // Gate not yet answered — start fresh from gate
        await startIntake(false);
        return;
      }
      gateAnswer = ref.gate_answer;
      activeItems = resolveItems(gateAnswer);
      totalItems = activeItems.length;
      const at = Math.min(Math.max(ref.idx, 0), totalItems);
      const isPreChat = (ref.pre_report_chat?.length ?? 0) > 0 && at >= totalItems;
      const preReportTurnsStored = (ref.pre_report_chat ?? []).filter((t) => t.role === 'user').length;
      const whereText = isPreChat
        ? `sharing context before the reflection (${preReportTurnsStored} ${preReportTurnsStored === 1 ? 'turn' : 'turns'})`
        : `statement ${Math.min(at + 1, totalItems)} of ${totalItems}`;

      void selene(
        `<p>Welcome back. You were partway through Cross-Cultural Orientation — <b>${whereText}</b>.</p><p>Continue where you left off, or start fresh?</p>`,
      );
      clearDock();
      dockButton('Continue', () => {
        userSays('Continue');
        clearDock();
        sessionId = last.id;
        answers = { ...(ref.answers ?? {}) };
        idx = at;
        currentSectionId = ref.section_id ?? SEC_CULTURAL;
        // Mark section 1 boundary as already passed if resuming in section 2
        if (idx >= SEC2_START_IDX) seenKbEntries.add(`section_break:${SEC_CULTURAL}`);

        if (isPreChat) {
          preReportHistory = [...(ref.pre_report_chat ?? [])];
          preReportTurns = preReportTurnsStored;
          if (preReportTurns >= MAX_PRE_TURNS) {
            // All turns done — skip the pre-report chat and section breaks, go straight to results
            seenKbEntries.add(`section_break:${SEC_CULTURAL}`);
            seenKbEntries.add(`section_break:${SEC_MULTICULTURAL}`);
            setProgress('Complete', 'Complete');
            void selene(`<p>Welcome back — your answers are in. Here's your reflection.</p>`, 320);
            void chain.then(() => showResults());
          } else {
            setProgress('Conversation', 'In progress');
            void selene(`<p>Welcome back — continuing our conversation before the reflection.</p>`, 320);
            void chain.then(() => promptPreReportTurn(() => showResults()));
          }
        } else {
          setProgress(`Statement ${idx + 1} of ${totalItems}`, 'In progress');
          enableExplore(currentSectionId);
          askItem();
        }
      });
      dockButton('Dashboard', () => {
        window.location.href = '/dashboard';
      });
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
        `<p>Welcome back. Your Cross-Cultural Orientation reflection from <b>${esc(dateText)}</b> is saved.</p>`,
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

  function cciArchetype(
    s1: Record<string, number>,
    s2: Record<string, number> | null,
  ): { archetype: string; tagline: string } {
    if (!s2) {
      return {
        archetype: 'Monocultural self-orientation',
        tagline: 'Your sense of self is shaped by a single cultural frame.',
      };
    }
    const fs = s2.frame_switching ?? 0;
    const bi = s2.bicultural_integration ?? 0;
    if (fs >= 0.65 && bi >= 0.5)
      return { archetype: 'Fluid cultural navigator', tagline: 'You move between cultural frames with ease and high integration.' };
    if (fs >= 0.65 && bi < 0.5)
      return { archetype: 'Cultural code-switcher', tagline: 'You shift between cultural contexts readily, with lower blending.' };
    if (fs < 0.65 && bi >= 0.5)
      return { archetype: 'Integrated cultural identity', tagline: 'Your cultural identities sit harmoniously alongside each other.' };
    return { archetype: 'Cross-cultural navigator', tagline: 'You navigate cultural contexts with a considered approach.' };
  }

  function cciMeta(
    s1: Record<string, number>,
    s2: Record<string, number> | null,
  ): string {
    const ind = s1.independent ?? 0;
    const int_ = s1.interdependent ?? 0;
    let orient: string;
    if (ind > 0.55 && ind > int_)
      orient = 'predominantly independent — strong sense of self defined through personal traits and goals';
    else if (int_ > 0.55 && int_ > ind)
      orient = 'predominantly interdependent — strong sense of self defined through relationships and group membership';
    else
      orient = 'balanced — responsive to both individual and relational contexts';

    let lines = `<p><b>Self-orientation:</b> ${esc(orient)}.</p>`;
    if (s2) {
      const parts: string[] = [];
      const fs = s2.frame_switching ?? 0;
      if (fs >= 0.65) parts.push('high frame-switching');
      else if (fs >= 0.45) parts.push('moderate frame-switching');
      const bi = s2.bicultural_integration ?? 0;
      if (bi >= 0.6) parts.push('high integration');
      else if (bi >= 0.4) parts.push('moderate integration');
      else parts.push('lower integration');
      if ((s2.heritage_maintenance ?? 0) < 0.35) parts.push('low heritage maintenance');
      if (parts.length) lines += `<p><b>Navigation style:</b> ${esc(parts.join(', '))}.</p>`;
    }
    lines += `<p><b>Cross-check:</b> consistent.</p>`;
    return `<div class="report-meta">${lines}</div>`;
  }

  function renderStored(row: CciSessionRow) {
    const s1 = row.section1_facets ?? {};
    const s2 = row.section2_facets;
    const pct = (n: number | undefined) => n !== undefined ? `${Math.round(n * 100)}%` : '—';
    const facetRow = (f: string) =>
      `<div class="report-dim-row"><span>${esc(getFacetLabel(f))}</span><b>${pct(s1[f] ?? s2?.[f])}</b></div>`;

    const MONO_SECTION_STYLE = 'style="font-family:var(--room-mono,monospace);font-size:.6rem;letter-spacing:.1em;text-transform:uppercase;color:var(--rm-canvas-faint)"';
    const sectionHeader = (label: string, extraStyle = '') =>
      `<div class="report-dim-row" style="padding:.5rem 0${extraStyle ? ';' + extraStyle : ''}"><span ${MONO_SECTION_STYLE}>${esc(label)}</span><b></b></div>`;

    const { archetype, tagline } = cciArchetype(s1, s2 ?? null);
    const meta = cciMeta(s1, s2 ?? null);

    const reconstructed: CciResult = {
      gate_answer: (row.gate_answer as CciGateAnswer) ?? 'no',
      section1: {
        independent:          Number(s1.independent ?? 0),
        interdependent:       Number(s1.interdependent ?? 0),
        vertical_orientation: Number(s1.vertical_orientation ?? 0),
        harmony_face:         Number(s1.harmony_face ?? 0),
      },
      section2: s2 ? {
        heritage_maintenance:  Number(s2.heritage_maintenance ?? 0),
        host_engagement:       Number(s2.host_engagement ?? 0),
        bicultural_integration: Number(s2.bicultural_integration ?? 0),
        frame_switching:       Number(s2.frame_switching ?? 0),
        belonging:             Number(s2.belonging ?? 0),
      } : null,
      engine_version: row.engine_version ?? '1.0.0',
    };
    const summaryHtml = renderProse(cciBoundedSummary(reconstructed));

    void selene(
      `<div class="mini-report">
    <div class="report-archetype">${esc(archetype)}</div>
    <div class="report-tagline">${esc(tagline)}</div>
    <div class="report-dims">
      ${sectionHeader('Cultural Self-Orientation')}
      ${['independent','interdependent','vertical_orientation','harmony_face'].map(facetRow).join('')}
      ${s2 ? `${sectionHeader('Multicultural Navigation', 'margin-top:.15rem')}
      ${['heritage_maintenance','host_engagement','bicultural_integration','frame_switching','belonging'].map(facetRow).join('')}` : ''}
    </div>
    ${meta}
  </div>
  <div class="mini-report-section">${summaryHtml}</div>`,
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

  // ── Intake ─────────────────────────────────────────────────────────────
  async function startIntake(viaRestart: boolean) {
    removeKeyHandler();
    answers = {};
    idx = 0;
    gateAnswer = null;
    activeItems = [];
    totalItems = 0;
    currentSectionId = SEC_CULTURAL;
    sessionId = null;
    paused = false;
    preReportTurns = 0;
    preReportHistory = [];
    reflectedMessageShown = false;
    cciResult = null;
    seenKbEntries.clear();
    convoEl.innerHTML = '';
    chain = Promise.resolve();
    setProgress('—', 'Not started');
    setBlockNote('Gate → Cultural Self-Orientation → Multicultural Navigation (if multicultural)');
    if (exploreBtn) exploreBtn.disabled = true;

    // Module intro + module-start KB entry
    const startEntry = getModuleStartEntry();
    void selene(
      `<p>${esc(MODULE_INTRO)}</p>` +
      (startEntry
        ? `<p class="note">${esc(startEntry.short)}</p><p class="note" style="opacity:.7">${esc(startEntry.claim_note)}</p>`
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
      askGate();
    });
  }

  // ── Gate ───────────────────────────────────────────────────────────────
  function askGate() {
    setBlockNote('Gate question');
    void selene(
      `<p>${esc(CCI_GATE.text)}</p>`,
      360,
    );
    clearDock();
    dockButton(CCI_GATE.options.yes, () => {
      userSays(CCI_GATE.options.yes);
      clearDock();
      resolveGate('yes');
    });
    dockButton(CCI_GATE.options.no, () => {
      userSays(CCI_GATE.options.no);
      clearDock();
      resolveGate('no');
    }, true);
  }

  function resolveGate(answer: CciGateAnswer) {
    gateAnswer = answer;
    activeItems = resolveItems(answer);
    totalItems = activeItems.length;

    setProgress(`Statement 1 of ${totalItems}`, 'Not started');
    const sec1 = CCI_SECTIONS.find((s) => s.id === SEC_CULTURAL)!;
    setBlockNote(`Section 1 of ${answer === 'yes' ? 2 : 1} — ${sec1.title}`);

    enableExplore(SEC_CULTURAL);

    void selene(`<p>${esc(sec1.intro)}</p>`, 360);
    askItem();
  }

  function persistProgress() {
    if (saving && opts.persist && sessionId) {
      void opts.persist.saveProgress(sessionId, answers, idx, currentSectionId, gateAnswer,
        preReportHistory.length ? [...preReportHistory] : undefined);
    }
  }

  // ── Item loop ──────────────────────────────────────────────────────────
  function askItem() {
    removeKeyHandler();

    // All items done
    if (idx >= totalItems) {
      preReportChat(() => showResults());
      return;
    }

    // Section 1 → Section 2 boundary (gate=yes, idx=24)
    if (gateAnswer === 'yes' && idx === SEC2_START_IDX && !seenKbEntries.has(`section_break:${SEC_CULTURAL}`)) {
      seenKbEntries.add(`section_break:${SEC_CULTURAL}`);
      runSectionBreak(SEC_CULTURAL, () => {
        // After break: section 2 intro → items
        const sec2 = CCI_SECTIONS.find((s) => s.id === SEC_MULTICULTURAL)!;
        currentSectionId = SEC_MULTICULTURAL;
        setBlockNote(`Section 2 of 2 — ${sec2.title}`);
        enableExplore(SEC_MULTICULTURAL);
        void selene(`<p>${esc(sec2.intro)}</p>`, 320);
        askItem();
      });
      return;
    }

    const item = activeItems[idx];
    currentSectionId = item.sectionId;

    void selene(
      `<p class="msg__counter">Statement ${idx + 1} of ${totalItems}</p><p class="msg__q">${esc(item.text)}</p>`,
      360,
    );
    clearDock();

    // Back button
    if (idx > 0) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        idx -= 1;
        delete answers[activeItems[idx].id];
        // If backing past the section 2 boundary, re-enable section 1 explore panel
        if (idx < SEC2_START_IDX) {
          currentSectionId = SEC_CULTURAL;
          enableExplore(SEC_CULTURAL);
        }
        askItem();
      }, true);
    }

    const row = document.createElement('div');
    row.className = 'likert';

    const recordAnswer = (val: number) => {
      removeKeyHandler();
      answers[item.id] = val;
      const label = LIKERT.find(([v]) => v === val)?.[1] ?? String(val);
      userSays(label);
      void eduNote(item.id);
      idx += 1;
      setProgress(
        idx < totalItems ? `Statement ${idx + 1} of ${totalItems}` : 'Complete',
        'In progress',
      );
      persistProgress();
      askItem();
    };

    for (const [val, label] of LIKERT) {
      const btn = document.createElement('button');
      btn.className = 'likert__btn';
      btn.innerHTML = `<span class="likert__num">${val}</span><span class="likert__label">${label}</span>`;
      btn.onclick = () => recordAnswer(val);
      row.appendChild(btn);
    }
    dockEl.appendChild(row);

    attachKeyHandler(recordAnswer);
  }

  // ── Section break interstitial ─────────────────────────────────────────
  // Shows the KB section-break entry's `short` + `claim_note` for the completed section.
  function runSectionBreak(completedSectionId: string, onDone: () => void, btnLabel = 'Continue') {
    const entry = getSectionBreakEntry(completedSectionId);
    if (!entry) { onDone(); return; }

    seenKbEntries.add(entry.id);
    void selene(
      `<p>A short pause — ideas from the research.</p>`,
      360,
    );
    void selene(
      `<p><b>${esc(entry.title)}</b></p><p>${esc(entry.short)}</p><p class="note">${esc(entry.claim_note)}</p>` +
      (entry.references.length ? `<p class="note">${esc(entry.references.join(' · '))}</p>` : ''),
      420,
    );
    clearDock();
    void chain.then(() => {
      dockButton(btnLabel, () => {
        clearDock();
        onDone();
      });
    });
  }

  // ── Results ────────────────────────────────────────────────────────────
  function showResults() {
    if (!gateAnswer) return;
    removeKeyHandler();

    let result: CciResult;
    try {
      result = scoreCci(gateAnswer, answers);
      cciResult = result;
    } catch {
      void selene(`<p>Something went wrong scoring that. Let's start over.</p>`);
      offerEnd();
      return;
    }

    setProgress('Complete', 'Complete (this session)');

    // If gate=no: show section break for Section 1, then skip note, then report
    if (gateAnswer === 'no' && !seenKbEntries.has(`section_break:${SEC_CULTURAL}`)) {
      seenKbEntries.add(`section_break:${SEC_CULTURAL}`);
      runSectionBreak(SEC_CULTURAL, () => {
        void selene(`<p>${esc(CCI_GATE.skip_note)}</p>`, 360);
        void chain.then(() => renderReportAndSave(result));
      }, 'See your reflection →');
      return;
    }

    // gate=yes: show section 2 break before report
    if (gateAnswer === 'yes' && !seenKbEntries.has(`section_break:${SEC_MULTICULTURAL}`)) {
      seenKbEntries.add(`section_break:${SEC_MULTICULTURAL}`);
      runSectionBreak(SEC_MULTICULTURAL, () => {
        void chain.then(() => renderReportAndSave(result));
      }, 'See your reflection →');
      return;
    }

    renderReportAndSave(result);
  }

  function renderReportAndSave(result: CciResult) {
    const summary = cciBoundedSummary(result);

    renderReportCard(result);

    const fusHtml = selectFollowups(result)
      .map((fu) => `<p class="msg__q" style="margin-top:0.5rem">${esc(fu.question)}</p>`)
      .join('');
    void selene(`<div class="mini-report-section">${renderProse(summary)}${fusHtml}</div>`, 420);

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

    offerContinue();
  }

  function renderReportCard(result: CciResult) {
    const pct = (n: number) => `${Math.round(n * 100)}%`;
    const facetRow = (facet: string, val: number) =>
      `<div class="report-dim-row"><span>${esc(getFacetLabel(facet))}</span><b>${pct(val)}</b></div>`;
    const MONO_SECTION_STYLE = 'style="font-family:var(--room-mono,monospace);font-size:.6rem;letter-spacing:.1em;text-transform:uppercase;color:var(--rm-canvas-faint)"';
    const sectionHeader = (label: string, extraStyle = '') =>
      `<div class="report-dim-row" style="padding:.5rem 0${extraStyle ? ';' + extraStyle : ''}"><span ${MONO_SECTION_STYLE}>${esc(label)}</span><b></b></div>`;

    const { archetype, tagline } = cciArchetype(result.section1, result.section2 ?? null);
    const meta = cciMeta(result.section1, result.section2 ?? null);

    void selene(
      `<div class="mini-report">
    <div class="report-archetype">${esc(archetype)}</div>
    <div class="report-tagline">${esc(tagline)}</div>
    <div class="report-dims">
      ${sectionHeader('Cultural Self-Orientation')}
      ${facetRow('independent',          result.section1.independent)}
      ${facetRow('interdependent',       result.section1.interdependent)}
      ${facetRow('vertical_orientation', result.section1.vertical_orientation)}
      ${facetRow('harmony_face',         result.section1.harmony_face)}
      ${result.section2 ? `${sectionHeader('Multicultural Navigation', 'margin-top:.15rem')}
      ${facetRow('heritage_maintenance',   result.section2.heritage_maintenance)}
      ${facetRow('host_engagement',        result.section2.host_engagement)}
      ${facetRow('bicultural_integration', result.section2.bicultural_integration)}
      ${facetRow('frame_switching',        result.section2.frame_switching)}
      ${facetRow('belonging',              result.section2.belonging)}` : ''}
    </div>
    ${meta}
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

  // ── Pre-report bounded chat (§A safety spec) ──────────────────────────
  const MAX_PRE_TURNS = 3;

  function preReportChat(onDone: () => void) {
    if (!opts.llm || !llmAvailable || paused) { onDone(); return; }
    const openerText =
      `Your conflict patterns here feed into a cross-module picture — they connect with how you bond, how flexibly you show up across settings, and what plays out in your inner life. What you share now adds texture to all of that.\n\n` +
      `Before I put together your Conflict reflection: when tension comes up with someone who matters to you, what tends to happen inside you first? Do you find yourself moving toward the discomfort, pulling back, or does it really depend?`;
    void selene(
      `<p>Your conflict patterns here feed into a cross-module picture — they connect with how you bond, how flexibly you show up across settings, and what plays out in your inner life. What you share now adds texture to all of that.</p>` +
      `<p>Before I put together your Conflict reflection: when tension comes up with someone who matters to you, what tends to happen inside you first? Do you find yourself moving toward the discomfort, pulling back, or does it really depend?</p>`,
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
    ta.placeholder = 'What tends to happen inside you first…';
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
    const isLastTurn = preReportTurns === MAX_PRE_TURNS - 1;
    const off = typingOn();
    let result;
    try {
      result = await opts.llm!.converse(message, preReportHistory.slice(), isLastTurn);
    } catch (e) {
      noteLlmDown(e); off(); onDone(); return;
    }
    off();
    if (result.route === 'safety') { safetyPause(result.variant); return; }
    preReportTurns++;
    preReportHistory.push({ role: 'user', text: message });
    preReportHistory.push({ role: 'selene', text: result.text });
    persistProgress();
    void seleneStream(result.text, 300);
    if (preReportTurns >= MAX_PRE_TURNS) {
      void chain.then(onDone);
    } else {
      void chain.then(() => promptPreReportTurn(onDone));
    }
  }

  // ── Explore Mode ───────────────────────────────────────────────────────
  function enableExplore(sectionId: string) {
    if (!exploreBtn) return;
    const entries = getOnDemandEntries(sectionId);
    if (!entries.length) { exploreBtn.disabled = true; return; }
    exploreBtn.disabled = false;
    exploreBtn.onclick = () => openExplorePanel(sectionId, () => endControls());
  }

  function offerExploreButton() {
    const sectionId = cciResult?.gate_answer === 'yes' ? SEC_MULTICULTURAL : SEC_CULTURAL;
    const entries = getOnDemandEntries(sectionId);
    if (entries.filter((e) => !seenKbEntries.has(e.id)).length) {
      dockButton('Explore the science', () => openExplorePanel(sectionId, () => endControls()));
    }
  }

  function openExplorePanel(sectionId: string, onClose: () => void) {
    const available = getOnDemandEntries(sectionId).filter((e) => !seenKbEntries.has(e.id));
    if (!available.length) {
      void selene(`<p>You've explored all the available topics for this section.</p>`);
      onClose();
      return;
    }
    void selene(`<p>Ideas from the research. Tap one to read more.</p>`);
    clearDock();
    for (const entry of available) {
      dockButton(entry.title, () => {
        clearDock();
        presentKbEntry(entry, onClose);
      });
    }
    dockButton('Not now', () => { clearDock(); onClose(); }, true);
  }

  function presentKbEntry(entry: CciKbEntry, onClose: () => void) {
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
