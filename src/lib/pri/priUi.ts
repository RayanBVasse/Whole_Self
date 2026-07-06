/**
 * priUi — all dynamic behaviour for the Inner Life (PRI) reading-room.
 *
 * Four-section staggered intake (71 original Likert items) with curious-text
 * interstitials at section breaks, a Channel 2 narrative-elicitation sequence
 * after Section 3, McAdams 3 life-story prompts after Section 4, arc + diverge
 * cross-validation, and a 4-sub-score report card.
 *
 * Item bank is loaded from pri_items.json via engine.ts — no hard-coded items here.
 *
 * Safety architecture (unchanged):
 *   Wall 1 (crisis gate) — every user free-text before any generation.
 *   Wall 2 (refusal filter) — applied server-side on every Selene reply.
 *   On any safety route: yield to signposting, conversation pauses.
 */
import {
  ALL_PRI_ITEMS,
  TOTAL_ITEMS,
  SECTION_ITEMS,
  SECTION_START,
  SECTION_BOUNDARY_IDXS,
  PRI_SECTIONS,
  SEC_CURIOSITY,
  SEC_REFLECTION,
  SEC_NARRATIVE,
  SEC_EMOTIONAL_GRANULARITY,
  MODULE_INTRO,
  MCADAMS_PROMPTS,
  scorePri,
  scoreSection,
  priBoundedSummary,
  shouldShowRuminationSafeguard,
  GLOBAL_CLAIM_BOUNDARY,
  BIG_FIVE_NOTE,
  type PriAnswers,
  type PriResult,
} from './engine';
import {
  PRI_EXPLORE_TOPICS,
  getPriTopic,
  getPriSectionBreakEntry,
  priExploreKey,
  type PriExploreTopic,
} from './explore';
import type { PriPersistenceAdapter, PriResumeRef, PriSessionRow } from './persistence';
import { PROVENANCE } from './provenance';

// ── Types ─────────────────────────────────────────────────────────────────

export type LlmSafety = { route: 'safety'; variant: string | null };
export type RoomGate = (text: string) => Promise<LlmSafety | { route: 'clear' }>;

export interface RoomNarrativeFlow {
  arc(texts: string[]): Promise<{
    redemption: number; contamination: number; trajectory: number[];
  } | null>;
  diverge(
    dimension: string,
    self_report_score: number,
    narrative_text: string,
  ): Promise<{ divergence: boolean; flags: string[]; lexicon_hits: Record<string, number>; note: string } | null>;
}

export interface RoomPortrait {
  getProfilingConsent(): Promise<boolean>;
  addFact(key: string, value: string): Promise<void>;
}

export class LlmDisabledError extends Error {}

export interface PriLlm {
  converse(
    message: string,
    history: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<LlmSafety | { route: 'clear'; text: string; source: string }>;
}

export interface PriRoomOptions {
  email: string;
  onLogout: () => void | Promise<void>;
  persist?: PriPersistenceAdapter;
  gate?: RoomGate;
  narrativeFlow?: RoomNarrativeFlow;
  llm?: PriLlm;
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

export function initPriRoom(opts: PriRoomOptions): void {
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

  function dockTextarea(placeholder: string, submitLabel: string, onSubmit: (text: string) => void) {
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 4;
    ta.placeholder = placeholder;
    dockEl.appendChild(ta);
    dockButton(submitLabel, () => {
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      onSubmit(text);
    });
  }

  // ── Keyboard handler ───────────────────────────────────────────────────
  let currentKeyHandler: ((e: KeyboardEvent) => void) | null = null;

  function attachKeyHandler(onKey: (val: number) => void) {
    removeKeyHandler();
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= 5) {
        e.preventDefault();
        onKey(n);
      }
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
  let answers: PriAnswers = {};
  let idx = 0;
  let sessionId: string | null = null;
  let saving = false;
  let paused = false;
  // Pre-report bounded chat state (§A safety spec)
  let preReportTurns = 0;
  let preReportHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  let reflectedMessageShown = false;
  const exploredTopics = new Set<string>();
  const interludedBoundaries = new Set<number | string>();
  let profilingConsent: boolean | null = null;
  let llmAvailable = !!opts.llm;
  let priResult: PriResult | null = null;
  let arcResult: { redemption: number; contamination: number; trajectory: number[] } | null = null;
  let divergeReflection: { divergence: boolean; flags: string[]; lexicon_hits: Record<string, number>; note: string } | null = null;
  let divergeNarrative: { divergence: boolean; flags: string[]; lexicon_hits: Record<string, number>; note: string } | null = null;
  const mcadamsTexts: Record<string, string> = {};
  let priReflectionNarrative = '';

  const noteLlmDown = (e: unknown) => {
    if (e instanceof LlmDisabledError) llmAvailable = false;
  };

  function setProgress(text: string, status: string) {
    progressEl.textContent = text;
    statusEl.textContent = status;
  }
  function setSessionNote(text: string) {
    sessionNoteEl.textContent = text;
  }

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
  function setBlockNote(text: string) {
    if (blockNoteEl) blockNoteEl.textContent = text;
  }

  // Map flat index to persistence block letter (A–E)
  function blockFor(i: number): PriResumeRef['block'] {
    if (i >= TOTAL_ITEMS)                               return 'mcadams';
    if (i >= SECTION_START[SEC_EMOTIONAL_GRANULARITY])  return 'E';
    if (i >= SECTION_START[SEC_NARRATIVE])              return 'D';
    if (i >= SECTION_START[SEC_REFLECTION])             return 'C';
    if (i >= SECTION_START[SEC_CURIOSITY])              return 'B';
    return 'A';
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
      const ref = last.resume_ref as PriResumeRef;
      const at = Math.min(Math.max(ref.idx, 0), TOTAL_ITEMS);
      const isMcAdams = ref.block === 'mcadams';
      const mcadamsDone = Object.keys(ref.mcadams ?? {}).length;
      const isPreChat = (ref.pre_report_chat?.length ?? 0) > 0;

      let whereText: string;
      if (isPreChat) {
        const turns = (ref.pre_report_chat ?? []).filter((t) => t.role === 'user').length;
        whereText = `sharing context before the reflection (${turns} ${turns === 1 ? 'turn' : 'turns'})`;
      } else if (isMcAdams) {
        whereText = `life-story prompts (${mcadamsDone} of ${MCADAMS_PROMPTS.length} answered)`;
      } else {
        whereText = `statement ${Math.min(at + 1, TOTAL_ITEMS)} of ${TOTAL_ITEMS}`;
      }

      void selene(
        `<p>Welcome back. You were partway through Inner Life — <b>${whereText}</b>.</p><p>Continue where you left off, or start fresh?</p>`,
      );
      clearDock();
      dockButton('Continue', () => {
        userSays('Continue');
        clearDock();
        sessionId = last.id;
        answers = { ...(ref.answers ?? {}) };
        Object.assign(mcadamsTexts, ref.mcadams ?? {});
        idx = at;
        if (ref.reflection_narrative) priReflectionNarrative = ref.reflection_narrative;
        // Mark boundaries up to this point as already interluded
        for (const b of SECTION_BOUNDARY_IDXS) {
          if (b <= idx) interludedBoundaries.add(b);
        }
        if (idx >= SECTION_START[SEC_NARRATIVE] || isMcAdams)             interludedBoundaries.add('cd_narrative');
        if (idx >= SECTION_START[SEC_EMOTIONAL_GRANULARITY] || isMcAdams) interludedBoundaries.add('de_eg');

        if (isPreChat) {
          preReportHistory = [...(ref.pre_report_chat ?? [])];
          preReportTurns = preReportHistory.filter((t) => t.role === 'user').length;
          setProgress('Conversation', 'In progress');
          void selene(`<p>Welcome back — continuing our conversation before the reflection.</p>`, 320);
          // Silently re-run narrative arc analysis (non-blocking; showResults handles null gracefully)
          const texts = MCADAMS_PROMPTS.map((p) => mcadamsTexts[p.key]).filter(Boolean);
          if (opts.narrativeFlow && texts.length >= 2) {
            void opts.narrativeFlow.arc(texts).then((r) => { arcResult = r; }).catch(() => {});
          }
          void chain.then(() => promptPreReportTurn(() => showResults()));
        } else if (isMcAdams) {
          setProgress('Narrative prompts', 'In progress');
          void selene(`<p>Welcome back — continuing with the life-story prompts.</p>`, 320);
          void chain.then(() => collectMcAdams(MCADAMS_PROMPTS, mcadamsDone));
        } else {
          setProgress(
            idx < TOTAL_ITEMS ? `Statement ${idx + 1} of ${TOTAL_ITEMS}` : 'Narrative prompts',
            'In progress',
          );
          askItem();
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
        `<p>Welcome back. Your Inner Life reflection from <b>${esc(dateText)}</b> is saved.</p>`,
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

  function renderStored(row: PriSessionRow) {
    const r = row.richness ?? 0;
    const c = row.curiosity ?? 0;
    const rf = row.reflection ?? 0;
    const n = row.narrative_identity ?? 0;
    const comp = row.composite ?? 0;
    // Emotional granularity is not yet persisted as a DB column — shown in bounded_summary text.
    const prose = row.bounded_summary
      ? `<div class="report__prose">${renderProse(row.bounded_summary)}</div>`
      : '';
    void selene(
      `<div class="report">
        <p class="report__score">${Math.round(comp * 100)}<span>%</span></p>
        <p class="report__band">Inner Life composite</p>
        <div class="report__sub">
          <p><b>Richness:</b> ${Math.round(r * 100)}% — ${esc(row.richness_band ?? '—')}</p>
          <p><b>Curiosity:</b> ${Math.round(c * 100)}% — ${esc(row.curiosity_band ?? '—')}</p>
          <p><b>Reflection:</b> ${Math.round(rf * 100)}% — ${esc(row.reflection_band ?? '—')}</p>
          <p><b>Narrative Identity:</b> ${Math.round(n * 100)}% — ${esc(row.narrative_band ?? '—')}</p>
        </div>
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

  // ── Intake ─────────────────────────────────────────────────────────────
  async function startIntake(viaRestart: boolean) {
    removeKeyHandler();
    answers = {};
    idx = 0;
    sessionId = null;
    paused = false;
    preReportTurns = 0;
    preReportHistory = [];
    reflectedMessageShown = false;
    priResult = null;
    arcResult = null;
    divergeReflection = null;
    divergeNarrative = null;
    Object.keys(mcadamsTexts).forEach((k) => delete mcadamsTexts[k]);
    priReflectionNarrative = '';
    exploredTopics.clear();
    interludedBoundaries.clear();
    convoEl.innerHTML = '';
    chain = Promise.resolve();
    setProgress('—', 'Not started');
    setBlockNote('Five sections: Richness · Curiosity · Reflection · Narrative · Emotional Granularity');

    void selene(
      `<p>${esc(MODULE_INTRO)}</p><p>You can also use keys 1–5 to respond, and there's a Back button if you want to revisit a statement.</p>`,
      viaRestart ? 200 : 420,
    );
    clearDock();
    dockButton('Begin', () => {
      clearDock();
      setProgress(`Statement 1 of ${TOTAL_ITEMS}`, 'In progress');
      if (saving && opts.persist) {
        void opts.persist.startSession().then((id) => {
          sessionId = id;
          if (!opts.persist!.available) {
            saving = false;
            setSessionNote("Saving unavailable right now — this session won't be stored.");
          }
        });
      }
      setBlockNote('Section 1 of 5 — Psychological Richness');
      void selene(`<p>${esc(PRI_SECTIONS[0].intro)}</p>`, 360);
      askItem();
    });
  }

  function persistProgress() {
    if (saving && opts.persist && sessionId) {
      const block = blockFor(idx);
      const extra: Parameters<typeof opts.persist.saveProgress>[5] = {};
      if (priReflectionNarrative) extra.reflection_narrative = priReflectionNarrative;
      if (preReportHistory.length) extra.pre_report_chat = [...preReportHistory];
      void opts.persist.saveProgress(sessionId, answers, idx, block, { ...mcadamsTexts }, Object.keys(extra).length ? extra : undefined);
    }
  }

  // ── Section-curious interstitial (A→B at 18, B→C at 38) ──────────────
  // Shows the section_break KB entry for the completed section.
  // C→D (54) and D→E (71) are handled by their own dedicated functions.
  function curiousInterlude(boundaryIdx: number, onDone: () => void) {
    const completedSectionIdx = SECTION_BOUNDARY_IDXS.indexOf(boundaryIdx); // 0 or 1
    const completedSection = PRI_SECTIONS[completedSectionIdx];
    const nextSection = PRI_SECTIONS[completedSectionIdx + 1];
    const kbEntry = getPriSectionBreakEntry(completedSection.id);

    setBlockNote('Section break — ideas from the science');
    void selene(`<p>A short break. Here's an idea from the research.</p>`, 360);
    if (kbEntry) {
      exploredTopics.add(kbEntry.id);
      void selene(
        `<p><b>${esc(kbEntry.title)}</b></p><p>${esc(kbEntry.paragraph)}</p>` +
        (kbEntry.references.length ? `<p class="note">${esc(kbEntry.references.join(' · '))}</p>` : '') +
        (kbEntry.claim_note ? `<p class="note">${esc(kbEntry.claim_note)}</p>` : ''),
        420,
      );
      if (kbEntry.elicitation_followup) {
        void selene(`<p class="msg__q">${esc(kbEntry.elicitation_followup)}</p>`, 360);
      }
    }
    clearDock();
    void chain.then(() => {
      dockButton('Continue', () => {
        clearDock();
        setBlockNote(`Section ${nextSection.order} of 5 — ${nextSection.title}`);
        void selene(`<p>${esc(nextSection.intro)}</p>`, 320);
        onDone();
      });
    });
  }

  // ── Section D→E interstitial (shows narrative_identity section_break KB entry) ─────
  function egSectionStartInterlude(onDone: () => void) {
    const kbEntry = getPriSectionBreakEntry(SEC_NARRATIVE);
    const sec5 = PRI_SECTIONS[4]; // emotional_granularity

    setBlockNote('Section break — ideas from the science');
    void selene(`<p>One more short break before the final section.</p>`, 360);
    if (kbEntry) {
      exploredTopics.add(kbEntry.id);
      void selene(
        `<p><b>${esc(kbEntry.title)}</b></p><p>${esc(kbEntry.paragraph)}</p>` +
        (kbEntry.references.length ? `<p class="note">${esc(kbEntry.references.join(' · '))}</p>` : '') +
        (kbEntry.claim_note ? `<p class="note">${esc(kbEntry.claim_note)}</p>` : ''),
        420,
      );
      if (kbEntry.elicitation_followup) {
        void selene(`<p class="msg__q">${esc(kbEntry.elicitation_followup)}</p>`, 360);
      }
    }
    clearDock();
    void chain.then(() => {
      dockButton('Continue', () => {
        clearDock();
        setBlockNote(`Section 5 of 5 — ${sec5.title}`);
        void selene(`<p>${esc(sec5.intro)}</p>`, 320);
        onDone();
      });
    });
  }

  function askItem() {
    removeKeyHandler();

    if (idx >= TOTAL_ITEMS) {
      askMcAdams();
      return;
    }

    // Section C→D boundary: special narrative elicitation (before Section 4 items)
    if (idx === SECTION_START[SEC_NARRATIVE] && !interludedBoundaries.has('cd_narrative')) {
      interludedBoundaries.add('cd_narrative');
      runBlockCNarrativeSequence(() => askItem());
      return;
    }

    // Section D→E boundary: emotional granularity section_start interstitial
    if (idx === SECTION_START[SEC_EMOTIONAL_GRANULARITY] && !interludedBoundaries.has('de_eg')) {
      interludedBoundaries.add('de_eg');
      egSectionStartInterlude(() => askItem());
      return;
    }

    // Regular section boundaries (A→B at 18, B→C at 38) → curious interlude
    if (
      SECTION_BOUNDARY_IDXS.includes(idx) &&
      idx !== SECTION_START[SEC_NARRATIVE] &&
      idx !== SECTION_START[SEC_EMOTIONAL_GRANULARITY] &&
      !interludedBoundaries.has(idx)
    ) {
      interludedBoundaries.add(idx);
      curiousInterlude(idx, () => askItem());
      return;
    }

    const item = ALL_PRI_ITEMS[idx];
    void selene(
      `<p class="msg__counter">Statement ${idx + 1} of ${TOTAL_ITEMS}</p><p class="msg__q">${esc(item.text)}</p>`,
      360,
    );
    clearDock();

    // Back button (not on first item)
    if (idx > 0) {
      dockButton('← Back', () => {
        removeKeyHandler();
        clearDock();
        idx -= 1;
        // Clear the previous item's answer so it can be re-answered
        delete answers[ALL_PRI_ITEMS[idx].id];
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
        idx < TOTAL_ITEMS ? `Statement ${idx + 1} of ${TOTAL_ITEMS}` : 'Narrative prompts',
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

    // Keyboard 1–5
    attachKeyHandler(recordAnswer);
  }

  // ── Section 3→4 narrative elicitation (after Reflection items) ─────────
  function runBlockCNarrativeSequence(onDone: () => void) {
    setBlockNote('Section 3 of 4 — Reflection (narrative)');
    void selene(
      `<p>Before we move to the last section — I'd like you to write for a moment about your own inner life, specifically around reflection and understanding.</p><p>When you try to understand yourself, what happens? Do you tend to arrive somewhere — at new clarity, or some kind of shift — or do things loop? Write what comes naturally; a few sentences to a short paragraph.</p>`,
      500,
    );
    dockTextarea('What happens when you try to understand yourself…', 'Share with Selene', (text) => {
      userSays(text);
      clearDock();
      void (async () => {
        // Wall 1 on the free-text
        if (opts.gate) {
          try {
            const g = await opts.gate(text);
            if (g.route === 'safety') { safetyPause(g.variant); return; }
          } catch { /* gate unreachable — continue */ }
        }
        priReflectionNarrative = text;
        persistProgress();

        // Channel 2: /diverge for self_reflection dimension
        if (opts.narrativeFlow) {
          try {
            const reflectionScore = scoreSection(SECTION_ITEMS[SEC_REFLECTION], answers);
            divergeReflection = await opts.narrativeFlow.diverge(
              'self_reflection',
              reflectionScore.normalized,
              text,
            );
          } catch { /* diverge failure is non-blocking */ }
        }

        // Show Section 3's section-break KB entry, then Section 4 intro → items
        const sec4 = PRI_SECTIONS[3]; // narrative_identity
        const sbEntry = getPriSectionBreakEntry(SEC_REFLECTION);

        setBlockNote('Section break — ideas from the science');
        void selene(`<p>A short break. Here's an idea from the research.</p>`, 360);
        if (sbEntry) {
          exploredTopics.add(sbEntry.id);
          void selene(
            `<p><b>${esc(sbEntry.title)}</b></p><p>${esc(sbEntry.paragraph)}</p>` +
            (sbEntry.references.length ? `<p class="note">${esc(sbEntry.references.join(' · '))}</p>` : '') +
            (sbEntry.claim_note ? `<p class="note">${esc(sbEntry.claim_note)}</p>` : ''),
            400,
          );
          if (sbEntry.elicitation_followup) {
            void selene(`<p class="msg__q">${esc(sbEntry.elicitation_followup)}</p>`, 360);
          }
        }
        clearDock();
        void chain.then(() => {
          dockButton('Continue', () => {
            clearDock();
            setBlockNote(`Section 4 of 5 — ${sec4.title}`);
            void selene(`<p>${esc(sec4.intro)}</p>`, 360);
            onDone();
          });
        });
      })();
    });
  }

  // ── McAdams prompts (after all Section 4 items) ────────────────────────
  function askMcAdams() {
    removeKeyHandler();
    setProgress('Narrative prompts', 'In progress');
    setBlockNote('Life stories — 3 short prompts');

    // Show emotional-granularity section-break KB entry before McAdams prompts
    const egBreak = getPriSectionBreakEntry(SEC_EMOTIONAL_GRANULARITY);
    if (egBreak && !exploredTopics.has(egBreak.id)) {
      exploredTopics.add(egBreak.id);
      void selene(
        `<p><b>${esc(egBreak.title)}</b></p><p>${esc(egBreak.paragraph)}</p>` +
        (egBreak.references.length ? `<p class="note">${esc(egBreak.references.join(' · '))}</p>` : '') +
        (egBreak.claim_note ? `<p class="note">${esc(egBreak.claim_note)}</p>` : ''),
        400,
      );
    }
    void selene(
      `<p>Thank you — that's the questionnaire done. Now three brief writing prompts. The stories we tell about our lives — especially the high points, the low points, and the turning points — carry important information about how we understand ourselves. I'll ask for each in turn; a few sentences is enough.</p>`,
      500,
    );
    const mcadamsQueue = [...MCADAMS_PROMPTS];
    collectMcAdams(mcadamsQueue, 0);
  }

  function collectMcAdams(prompts: typeof MCADAMS_PROMPTS, qi: number) {
    if (paused) return;
    if (qi >= prompts.length) {
      void processMcAdamsNarratives();
      return;
    }
    const prompt = prompts[qi];
    void selene(`<p class="msg__q">${esc(prompt.text)}</p>`, 400);
    dockTextarea(
      prompt.key === 'high' ? 'A high point in your life…'
        : prompt.key === 'low' ? 'A difficult time…'
        : 'A turning point…',
      'Share with Selene',
      (text) => {
        userSays(text);
        clearDock();
        void (async () => {
          // Wall 1 on every McAdams free-text
          if (opts.gate) {
            try {
              const g = await opts.gate(text);
              if (g.route === 'safety') { safetyPause(g.variant); return; }
            } catch { /* gate unreachable — continue */ }
          }
          mcadamsTexts[prompt.key] = text;
          persistProgress();
          collectMcAdams(prompts, qi + 1);
        })();
      },
    );
  }

  async function processMcAdamsNarratives() {
    setProgress('Analysing…', 'In progress');
    const off = typingOn();

    const texts = MCADAMS_PROMPTS.map((p) => mcadamsTexts[p.key]).filter(Boolean);
    if (opts.narrativeFlow && texts.length >= 2) {
      try {
        arcResult = await opts.narrativeFlow.arc(texts);
      } catch { /* non-blocking */ }
    }

    const combinedNarrative = texts.join('\n\n');
    if (opts.narrativeFlow && combinedNarrative) {
      try {
        const nScore = scoreSection(SECTION_ITEMS[SEC_NARRATIVE], answers);
        divergeNarrative = await opts.narrativeFlow.diverge(
          'narrative_identity',
          nScore.normalized,
          combinedNarrative,
        );
      } catch { /* non-blocking */ }
    }

    off();
    preReportChat(() => showResults());
  }

  // ── Results ────────────────────────────────────────────────────────────
  function showResults() {
    let result: PriResult;
    try {
      result = scorePri(answers);
      priResult = result;
    } catch {
      void selene(`<p>Something went wrong scoring that. Let's start over.</p>`);
      offerEnd();
      return;
    }

    setProgress('Complete', 'Complete (this session)');

    const summary = priBoundedSummary(
      result,
      divergeReflection,
      arcResult,
      divergeNarrative,
    );

    renderReportCard(result, summary);

    // Wall 3 — rumination safeguard (PRI only, §B safety spec)
    if (shouldShowRuminationSafeguard(result.reflection_facets)) {
      const w3topic = getPriTopic('pri_ex_06');
      if (w3topic) {
        exploredTopics.add('pri_ex_06');
        void selene(
          `<p class="note">Deep reflection can sometimes tip from insight into rumination — returning to the same questions without arriving somewhere new. The note below is worth having.</p>` +
          `<p><b>${esc(w3topic.title)}</b></p><p>${esc(w3topic.paragraph)}</p>` +
          `<p class="note">${esc(w3topic.references.join(' · '))}</p>` +
          `<p><a href="/support">If any of this feels heavy, support is here →</a></p>`,
          500,
        );
      }
    }

    if (opts.persist && saving && sessionId) {
      void opts.persist.complete(
        sessionId,
        result,
        arcResult as Record<string, unknown> | null,
        divergeReflection as Record<string, unknown> | null,
        divergeNarrative as Record<string, unknown> | null,
        summary,
        { ...mcadamsTexts },
        priReflectionNarrative || undefined,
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

    enableExplore();
    offerContinue();
  }

  function renderReportCard(result: PriResult, summaryProse?: string) {
    const pct = (n: number) => `${Math.round(n * 100)}%`;
    const prose = summaryProse
      ? `<div class="report__prose">${renderProse(summaryProse)}</div>`
      : '';
    void selene(
      `<div class="report">
        <p class="report__score">${pct(result.composite)}</p>
        <p class="report__band">Inner Life composite (exploratory aggregate)</p>
        <div class="report__sub">
          <p><b>Richness:</b> ${pct(result.richness.normalized)} — ${esc(result.richness.band_desc)}</p>
          <p><b>Curiosity:</b> ${pct(result.curiosity.normalized)} — ${esc(result.curiosity.band_desc)}</p>
          <p><b>Reflection &amp; Insight:</b> ${pct(result.reflection.normalized)} — ${esc(result.reflection.band_desc)}</p>
          <p><b>Emotional Granularity:</b> ${pct(result.emotional_granularity.normalized)} — ${esc(result.emotional_granularity.band_desc)}</p>
        </div>
        <div class="report__sub">
          <p><b>Narrative Identity</b> (synthesis layer): ${pct(result.narrative_identity.normalized)} — ${esc(result.narrative_identity.band_desc)}</p>
          ${
            arcResult
              ? `<p><b>Narrative arc:</b> Redemption ${pct(arcResult.redemption)} · Contamination ${pct(arcResult.contamination)}</p>`
              : ''
          }
        </div>
        ${prose}
        <p class="note">${esc(GLOBAL_CLAIM_BOUNDARY)}</p>
        <p class="note" style="margin-top:0.6rem"><b>Big Five context:</b> ${esc(BIG_FIVE_NOTE)}</p>
      </div>`,
      700,
    );
  }

  // ── End controls ───────────────────────────────────────────────────────
  function offerContinue() {
    void chain.then(() => { endControls(); });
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
    enableExplore();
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
      `Your inner patterns here connect with what your other reflections show about how you relate, adapt, and engage socially. Together they reveal a fuller picture than any one dimension can.\n\n` +
      `Before I put together your Rumination reflection: is there a recurring thought or feeling that tends to follow you around — something your mind returns to even when you try to step away? You don't have to name it precisely. Just describe what it tends to circle back to.`;
    void selene(
      `<p>Your inner patterns here connect with what your other reflections show about how you relate, adapt, and engage socially. Together they reveal a fuller picture than any one dimension can.</p>` +
      `<p>Before I put together your Rumination reflection: is there a recurring thought or feeling that tends to follow you around — something your mind returns to even when you try to step away? You don't have to name it precisely. Just describe what it tends to circle back to.</p>`,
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
    ta.placeholder = 'What does your mind tend to return to…';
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
    persistProgress();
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

  // ── Explore Mode (sidebar and post-completion) ─────────────────────────
  function enableExplore() {
    if (exploreBtn) {
      exploreBtn.disabled = false;
      exploreBtn.onclick = () => openExplorePanel(() => endControls());
    }
  }

  function offerExploreButton() {
    if (PRI_EXPLORE_TOPICS.length) {
      dockButton('Explore the science', () => openExplorePanel(() => endControls()));
    }
  }

  function openExplorePanel(onClose: () => void) {
    const available = PRI_EXPLORE_TOPICS.filter(
      (t) => !exploredTopics.has(t.id) && (!t.trigger || t.trigger.includes('on_demand')),
    );
    if (!available.length) {
      void selene(`<p>You've explored all the available topics for this module.</p>`);
      onClose();
      return;
    }
    void selene(`<p>Ideas from the science of inner life. Tap one and I'll tell you about it.</p>`);
    clearDock();
    for (const topic of available) {
      dockButton(topic.title, () => {
        clearDock();
        presentExploreTopic(topic, onClose);
      });
    }
    dockButton('Not now', () => { clearDock(); onClose(); }, true);
  }

  function presentExploreTopic(topic: PriExploreTopic, onClose: () => void) {
    exploredTopics.add(topic.id);
    void selene(
      `<p><b>${esc(topic.title)}</b></p><p>${esc(topic.paragraph)}</p><p class="note">${esc(topic.references.join(' · '))}</p>`,
      400,
    );
    void selene(`<p class="msg__q">${esc(topic.elicitation_followup)}</p>`, 360);
    dockTextarea('In your own words…', 'Share', (text) => {
      userSays(text);
      clearDock();
      void (async () => {
        if (opts.gate) {
          try {
            const g = await opts.gate(text);
            if (g.route === 'safety') { safetyPause(g.variant); return; }
          } catch { /* gate unreachable */ }
        }
        if (text && opts.portrait) {
          const profiling = await getProfilingConsent();
          if (profiling) {
            try {
              await opts.portrait.addFact(priExploreKey(topic.id), text);
            } catch { /* non-blocking */ }
          }
        }
        onClose();
      })();
    });
    dockButton('Close', () => { clearDock(); onClose(); }, true);
  }

  async function getProfilingConsent(): Promise<boolean> {
    if (profilingConsent !== null) return profilingConsent;
    try {
      profilingConsent = opts.portrait ? await opts.portrait.getProfilingConsent() : false;
    } catch {
      profilingConsent = false;
    }
    return profilingConsent!;
  }

}
