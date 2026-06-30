/**
 * roomUi — all dynamic behaviour for the reading-room app surface.
 *
 * Two journeys share this module:
 * - SCRIPTED (default): the deterministic intake — 19 items, narrative,
 *   engine-rendered results. No LLM anywhere.
 * - LLM (when a RoomLlm adapter is injected, i.e. PUBLIC_WSAI_LLM=1 and the
 *   server flag is on): after the narrative, Selene asks up to 3 adaptive
 *   follow-ups (server: Wall 1 → engine → Sonnet → Wall 2, deterministic
 *   fallback), every free-text turn is gated server-side before she proceeds,
 *   the reflection is Selene's bounded phrasing of the STRUCTURED scores, and
 *   the sidebar "Generate report" button produces the STI mini report.
 *   On any safety route Selene yields to signposting (spec §9): calm message,
 *   /support link, conversation pauses — no conversational reply, ever.
 *   Any LLM failure degrades silently to the scripted journey.
 *
 * Persistence (consent-first), theme, resume and the provenance notes behave
 * identically in both journeys.
 */
import { CORE_ITEMS, VARIETY_ITEMS, SELFREG_ITEMS, run, bandFor, BIG_FIVE_NOTE, type Answers, type EngineResult } from './engine';
import { PROVENANCE } from './provenance';
import type { PersistenceAdapter, SessionRow, StiResumeRef } from './persistence';
import { EXPLORE_TOPICS, exploreKey, type ExploreTopic } from './explore';

export type LlmSafety = { route: 'safety'; variant: string | null };

/** Always-on crisis gate (Wall 1), independent of the LLM flag. */
export type RoomGate = (text: string) => Promise<LlmSafety | { route: 'clear' }>;

/** Minimal self-portrait surface the room needs for Explore Mode (spec §11). */
export interface RoomPortrait {
  getProfilingConsent(): Promise<boolean>;
  addFact(key: string, value: string): Promise<void>;
}
export interface RoomLlm {
  gate(text: string): Promise<LlmSafety | { route: 'clear' }>;
  followups(
    answers: Answers,
    narrative: string,
  ): Promise<LlmSafety | { route: 'clear'; followups: Array<{ question: string }>; source: string }>;
  reflect(
    answers: Answers,
    narrative: string,
    followupAnswers: string[],
  ): Promise<LlmSafety | { route: 'clear'; text: string; source: string; engine: EngineResult }>;
  report(
    answers: Answers,
    narrative: string,
  ): Promise<LlmSafety | { route: 'clear'; text: string; source: string }>;
  converse(
    message: string,
    history: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<LlmSafety | { route: 'clear'; text: string; source: string }>;
}

/** Thrown by the adapter when the server says the LLM layer is disabled. */
export class LlmDisabledError extends Error {}

export interface RoomOptions {
  email: string;
  onLogout: () => void | Promise<void>;
  /** Optional persistence adapter; omitted → ephemeral session. */
  persist?: PersistenceAdapter;
  /** Optional LLM adapter; omitted → scripted journey. */
  llm?: RoomLlm;
  /** Always-on crisis gate (Wall 1). Present even when the LLM is off, so the
   *  deterministic Explore follow-ups are still screened. */
  gate?: RoomGate;
  /** Self-portrait surface — Explore stores user-stated facts when profiling
   *  consent is on (omitted → Explore runs but nothing is persisted). */
  portrait?: RoomPortrait;
  /** Skip streaming delays (used by automated verification). */
  fast?: boolean;
}


const SAFETY_LINES: Record<string, string> = {
  crisis:
    'It sounds like you may be carrying something very heavy right now. You don’t have to do that alone — and you deserve support from a person, today.',
  bereavement:
    'Losing someone — especially to suicide — is one of the hardest things a person can carry. Support is here if you’d like it.',
  professional_referral:
    'What you’re describing is worth talking through with someone trained to help. Here’s a gentle place to start.',
};

export function initRoom(opts: RoomOptions): void {
  const $ = (id: string) => document.getElementById(id)!;
  const shell = $('room-shell');
  const convoEl = $('convo');
  const dockEl = $('dock');
  const logoutBtn = $('rm-logout') as HTMLButtonElement;
  const emailEl = $('side-email');
  const progressEl = $('side-progress');
  const statusEl = $('side-status');
  const sessionNoteEl = $('side-session-note');
  const restartBtn = $('side-restart') as HTMLButtonElement;
  const reportBtn = document.getElementById('side-report') as HTMLButtonElement | null;
  const exploreBtn = document.getElementById('side-explore') as HTMLButtonElement | null;

  emailEl.textContent = opts.email;
  if (exploreBtn && EXPLORE_TOPICS.length) {
    exploreBtn.onclick = () =>
      openExplore({
        intro: 'A few ideas from the science of solitude — tap one and I’ll tell you about it.',
        closeLabel: 'Not now',
        onClose: endControls,
      });
  }

  logoutBtn.addEventListener('click', () => void opts.onLogout());
  restartBtn.addEventListener('click', () => void startIntake(true));

  // ── conversation helpers (simulated streaming) ────────────────────────
  const escapeHtml = (s: unknown) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

  /** Escape, then render minimal markdown (**bold**) + paragraph breaks. */
  const renderProse = (s: string) =>
    escapeHtml(s)
      .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
      .split(/\n{2,}/)
      .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
      .join('');

  const scrollDown = () => {
    // Desktop: the conversation pane owns the scroll. Mobile: the page does.
    convoEl.scrollTop = convoEl.scrollHeight;
    window.scrollTo({ top: document.body.scrollHeight, behavior: opts.fast ? 'auto' : 'smooth' });
  };

  const sleep = (ms: number) =>
    opts.fast ? Promise.resolve() : new Promise((r) => setTimeout(r, ms));

  /** Sequential message queue so bubbles appear one after another. */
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

  /** Selene message with a typing indicator beforehand. */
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

  /**
   * Selene reply revealed as streaming PLAIN text (typing indicator, then
   * word-by-word). The text has already cleared Wall 2 server-side before it
   * arrives, so the reveal is purely cosmetic — we never stream un-filtered
   * tokens. Used for the open conversation; structured cards stay instant.
   */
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
      const paras = text.split(/\n{2,}/);
      for (let pi = 0; pi < paras.length; pi++) {
        const p = document.createElement('p');
        d.appendChild(p);
        for (const word of paras[pi].split(/(\s+)/)) {
          p.append(document.createTextNode(word));
          scrollDown();
          await sleep(opts.fast ? 0 : 16);
        }
      }
    });
  }

  /** A persistent typing indicator for real server calls. */
  function typingOn(): () => void {
    const t = document.createElement('div');
    t.className = 'typing';
    t.innerHTML = '<i></i><i></i><i></i>';
    void enqueue(async () => {
      convoEl.appendChild(t);
      scrollDown();
    });
    return () => t.remove();
  }

  /** Provenance / educational note (shown after an answer). */
  function eduNote(itemId: string): Promise<void> {
    const p = PROVENANCE[itemId];
    if (!p) return Promise.resolve();
    return enqueue(async () => {
      await sleep(160);
      appendNow('msg--edu', `<b>${escapeHtml(p.construct)}</b> · ${escapeHtml(p.source)} — ${p.note}`);
    });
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

  const clearDock = () => {
    dockEl.innerHTML = '';
  };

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
      if (!text) {
        ta.focus();
        return;
      }
      onSubmit(text);
    });
  }

  /** Follow-up question dock: textarea + "Share with Selene" + optional "Next Q" + "Mini-STI report". */
  function dockFollowupInput(
    qi: number,
    totalQ: number,
    onAnswer: (text: string) => void,
    onSkip: () => void,
    onMiniReport: () => void,
  ) {
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 4;
    ta.placeholder = 'In your own words…';
    ta.maxLength = 2000;
    dockEl.appendChild(ta);
    const shareBtn = dockButton('Share with Selene', () => {
      const text = ta.value.trim();
      if (!text) { ta.focus(); return; }
      onAnswer(text);
    });
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) shareBtn.click();
    });
    if (qi < totalQ - 1) {
      dockButton('Next Q', onSkip, true);
    }
    dockButton('Mini-STI report', onMiniReport, true);
  }

  // ── intake state ──────────────────────────────────────────────────────
  const ITEMS = [
    ...CORE_ITEMS.map((i) => ({ id: i.id, text: i.text })),
    ...VARIETY_ITEMS.map((i) => ({ id: i.id, text: i.text })),
    ...SELFREG_ITEMS.map((i) => ({ id: i.id, text: i.text })),
  ];
  const LIKERT: Array<[number, string]> = [
    [1, 'Strongly disagree'],
    [2, 'Disagree'],
    [3, 'Neutral'],
    [4, 'Agree'],
    [5, 'Strongly agree'],
  ];

  // The 19 items are presented in staggered groups (by construct). Each entry
  // is the index of a group's FIRST item, after the opening group. Before each
  // new group Selene runs a short Explore interlude (a trivia topic + its
  // follow-up), then introduces the group. GROUP_INTRO keyed by the same index.
  const GROUP_STARTS = [4, 10, 15];
  const GROUP_INTRO: Record<number, string> = {
    4: 'Now a few about how steady your sense of yourself stays when no one’s around.',
    10: 'Now a few about the texture of your time alone.',
    15: 'And a few about what you do with difficult feelings when you’re alone.',
  };
  // Group boundaries whose interlude has already been offered this run.
  const interludedBoundaries = new Set<number>();

  let answers: Answers = {};
  let idx = 0;
  let sessionId: string | null = null;
  let saving = false; // consent given AND adapter usable
  let lastNarrative = '';
  let paused = false;
  // Accumulates free-text phase data that extends resume_ref beyond Likert state.
  let resumeData: Omit<StiResumeRef, 'idx' | 'answers'> = {};
  // Pre-report bounded chat state (§A safety spec)
  let preReportTurns = 0;
  let preReportHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  let reflectedMessageShown = false;
  // Mini-report: cached result after background generation; pending flag when
  // user taps "View" before generation has finished.
  let miniReportCache: { engine: EngineResult; text: string } | null = null;
  let miniReportViewPending = false;
  let postTurns = 0;
  let postHistory: Array<{ role: 'user' | 'selene'; text: string }> = [];
  let awaitingPostChat = false;
  const MAX_POST_TURNS = 3;
  // Explore Mode — topics whose follow-up has been answered this session.
  const exploredTopics = new Set<string>();
  let profilingConsent: boolean | null = null; // lazily resolved, then cached
  // Whether the server LLM layer is reachable. Flips false the first time any
  // endpoint answers 503 (WSAI_LLM_ENABLED off), so we stop offering live chat.
  let llmAvailable = !!opts.llm;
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

  function enableReport() {
    if (!reportBtn || !opts.llm) return;
    reportBtn.disabled = false;
    reportBtn.onclick = () => void generateReport();
  }
  function disableReport() {
    if (!reportBtn) return;
    reportBtn.disabled = true;
    reportBtn.onclick = null;
  }

  // ── boot: consent + resume routing ────────────────────────────────────
  void boot();

  async function boot() {
    const p = opts.persist;
    if (!p || !p.available) {
      saving = false;
      setSessionNote('This session isn’t saved.');
      await startIntake(false);
      return;
    }

    const consent = await p.getConsent();
    if (!p.available) {
      saving = false;
      setSessionNote('Saving unavailable right now — this session won’t be stored.');
      await startIntake(false);
      return;
    }

    if (!consent) {
      await askConsent();
      return;
    }

    saving = true;
    setSessionNote('Saving is on — you can pause and return anytime.');
    await routeFromHistory();
  }

  async function askConsent() {
    void selene(
      '<p>Hello — I’m Selene. Before we begin, one plain question.</p><p>May I <b>save your answers and reflection to your account</b>, so you can pause and come back later? You can view and delete everything at any time, and saying no just means this session isn’t stored.</p>',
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
            : 'Saving unavailable right now — this session won’t be stored.',
        );
        await startIntake(false);
      })();
    });
    dockButton('Don’t save this time', () => {
      userSays('Don’t save this time');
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
      setSessionNote('Saving unavailable right now — this session won’t be stored.');
      await startIntake(false);
      return;
    }

    if (last && last.status === 'intake_in_progress' && last.resume_ref) {
      const ref = last.resume_ref;
      const phase = ref.phase;
      const at = Math.min(Math.max(ref.idx, 0), ITEMS.length);

      let whereText: string;
      if (!phase || at < ITEMS.length) {
        whereText = `statement ${Math.min(at + 1, ITEMS.length)} of ${ITEMS.length}`;
      } else if (phase === 'narrative') {
        whereText = 'sharing about a time you spent alone';
      } else if (phase === 'followups') {
        const done = ref.followup_answers?.length ?? 0;
        const total = ref.followup_questions?.length ?? 3;
        whereText = `follow-up questions (${done} of ${total} answered)`;
      } else {
        const turns = (ref.pre_report_chat ?? []).filter((t) => t.role === 'user').length;
        whereText = `adding context before the reflection (${turns} ${turns === 1 ? 'turn' : 'turns'})`;
      }

      void selene(
        `<p>Welcome back. You were partway through Solitude — <b>${whereText}</b>.</p><p>Continue where you left off, or start fresh?</p>`,
      );
      clearDock();
      dockButton('Continue', () => {
        userSays('Continue');
        clearDock();
        sessionId = last.id;
        answers = { ...(ref.answers ?? {}) };
        idx = at;
        // Restore free-text state from the ref
        const { idx: _i, answers: _a, ...freeText } = ref;
        resumeData = freeText;
        if (ref.narrative) lastNarrative = ref.narrative;

        if (!phase || idx < ITEMS.length) {
          setProgress(
            idx < ITEMS.length ? `Statement ${idx + 1} of ${ITEMS.length}` : 'Narrative',
            'In progress',
          );
          if (idx < ITEMS.length) {
            askItem();
          } else {
            // All statements answered; skip re-showing orientation on resume.
            void selene('<p>Welcome back — picking up where you left off.</p>', 320);
            void chain.then(() => askNarrative());
          }
        } else if (phase === 'narrative') {
          setProgress('Narrative', 'In progress');
          void selene(`<p>Your reflection was saved — picking up where we left off.</p>`, 320);
          void chain.then(() => {
            if (opts.llm && llmAvailable) {
              void llmJourney(lastNarrative);
            } else {
              showScriptedResults(lastNarrative);
            }
          });
        } else if (phase === 'followups') {
          setProgress('Follow-up questions', 'In progress');
          if (opts.llm && llmAvailable) {
            resumeFollowups(ref);
          } else {
            showScriptedResults(lastNarrative);
          }
        } else {
          // pre_report_chat
          preReportHistory = [...(ref.pre_report_chat ?? [])];
          preReportTurns = preReportHistory.filter((t) => t.role === 'user').length;
          const followupAnswers = ref.followup_answers ?? [];
          setProgress('Conversation', 'In progress');
          // Replay follow-up Q/As before the pre-report chat resumes.
          replayFollowupHistory(ref);
          for (const turn of preReportHistory) {
            if (turn.role === 'selene') {
              appendNow('msg msg--selene', `<p>${escapeHtml(turn.text)}</p>`);
            } else {
              appendNow('msg msg--user', escapeHtml(turn.text));
            }
          }
          void selene(`<p>Welcome back — continuing where we left off.</p>`, 320);
          void chain.then(() => promptPreReportTurn(() => void finishWithReflection(lastNarrative, followupAnswers)));
        }
      });
      const freshBtn = dockButton('Start fresh', () => {
        userSays('Start fresh');
        clearDock();
        void startIntake(false);
      }, true);
      freshBtn.innerHTML = 'Start fresh <i>(not available in free version)</i>';
      return;
    }

    // Mini-report triggered but page reloaded before completeMini finished.
    if (last && last.status === 'intake_in_progress' && last.resume_ref?.mini_report_triggered) {
      const ref = last.resume_ref;
      sessionId = last.id;
      answers = { ...(ref.answers ?? {}) };
      if (ref.narrative) lastNarrative = ref.narrative;
      const { idx: _i, answers: _a, ...freeText } = ref;
      resumeData = freeText;
      lockIntake();
      setProgress('Complete', 'STI complete');
      setReflectionNote('Mini-reflection ready.');
      addViewReflectionBtn(() => { if (miniReportCache) showMiniReport(); });
      void selene('<p>Welcome back. Your Solitude exploration is complete — regenerating your mini-reflection.</p>', 320);
      void chain.then(() => {
        clearDock();
        const viewBtn = dockButton('View mini-reflection', () => {
          if (miniReportCache) {
            showMiniReport();
          } else {
            miniReportViewPending = true;
            viewBtn.textContent = 'Preparing…';
            viewBtn.disabled = true;
          }
        });
        const pfi = document.createElement('a');
        pfi.className = 'dock-btn dock-btn--ghost';
        pfi.href = '/pfi';
        pfi.textContent = 'Start PFI exploration';
        dockEl.appendChild(pfi);
        const back = document.createElement('a');
        back.className = 'dock-btn dock-btn--ghost';
        back.href = '/dashboard';
        back.textContent = 'Back to dashboard';
        dockEl.appendChild(back);
      });
      const narrative = lastNarrative;
      void (async () => {
        let engineResult: EngineResult;
        try { engineResult = run(answers, narrative); } catch { return; }
        // Reuse previously generated text if available — avoids a different report on reload.
        let reportText = ref.mini_report_text ?? engineResult.bounded_summary;
        if (!ref.mini_report_text && opts.llm && llmAvailable) {
          try {
            const r = await opts.llm.report(answers, narrative);
            if (r.route !== 'safety') reportText = r.text;
          } catch (e) { noteLlmDown(e); }
        }
        miniReportCache = { engine: engineResult, text: reportText };
        if (saving && opts.persist && sessionId) {
          await opts.persist.completeMini(sessionId, engineResult, reportText, resumeData.followup_answers ?? undefined);
        }
        if (miniReportViewPending) { miniReportViewPending = false; showMiniReport(); }
      })();
      return;
    }

    if (last && last.status === 'intake_complete') {
      sessionId = last.id;
      lockIntake();
      setProgress('Complete', 'STI complete');
      setReflectionNote('Mini-reflection ready.');
      addViewReflectionBtn(() => { userSays('View mini-reflection'); clearDock(); awaitingPostChat = true; renderStored(last); });
      void selene('<p>Welcome back. Your Solitude exploration is complete.</p>');
      clearDock();
      dockButton('View mini-reflection', () => {
        userSays('View mini-reflection');
        clearDock();
        awaitingPostChat = true;
        renderStored(last);
      });
      const pfi = document.createElement('a');
      pfi.className = 'dock-btn dock-btn--ghost';
      pfi.href = '/pfi';
      pfi.textContent = 'Start PFI exploration';
      dockEl.appendChild(pfi);
      const back = document.createElement('a');
      back.className = 'dock-btn dock-btn--ghost';
      back.href = '/dashboard';
      back.textContent = 'Back to dashboard';
      dockEl.appendChild(back);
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
        `<p>Welcome back. Your Solitude reflection from <b>${escapeHtml(dateText)}</b> is saved.</p>`,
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

  /** Render a stored (reflected) run without re-running the intake. */
  function renderStored(row: SessionRow) {
    if (row.composite !== null && row.band && row.capacities) {
      const desc = bandFor(row.composite).desc;
      const caps = Object.entries(row.capacities)
        .map(([c, s]) => `<li><span>${escapeHtml(c)}</span><b>${s}/10</b></li>`)
        .join('');
      const v = (row.variety ?? {}) as Record<string, unknown>;
      const sr = (row.selfreg ?? {}) as Record<string, unknown>;
      const xv = (row.cross_validation ?? {}) as Record<string, unknown>;
      // Build prose section — bounded summary + followup questions in one card.
      let proseHtml = '';
      if (row.bounded_summary) proseHtml += renderProse(row.bounded_summary);
      if (row.followups?.length) {
        const fu = row.followups.map((f) => `<li>${escapeHtml(f.question)}</li>`).join('');
        proseHtml += `<p><b>A few things you might sit with:</b></p><ul>${fu}</ul>`;
      }
      const prose = proseHtml ? `<div class="report__prose">${proseHtml}</div>` : '';
      void selene(
        `<div class="report">
          <p class="report__score">${row.composite}<span>/50</span></p>
          <p class="report__band">${escapeHtml(row.band)}</p>
          <p class="report__desc">${escapeHtml(desc)}</p>
          <ul class="report__caps">${caps}</ul>
          <div class="report__sub">
            <p><b>Solitude variety:</b> ${escapeHtml(String(v.orientation ?? '—'))}, used mainly in a ${escapeHtml(String(v.dominant_use ?? '—'))} way.</p>
            <p><b>Self-regulation:</b> ${escapeHtml(String(sr.label ?? '—'))}.</p>
            <p><b>Cross-check:</b> ${escapeHtml(String(xv.result ?? '—'))}.</p>
          </div>
          ${prose}
        </div>`,
        600,
      );
    }
    offerContinue();
  }

  // ── safety pause (Selene yields — spec §9) ───────────────────────────
  function safetyPause(variant: string | null) {
    paused = true;
    const v = variant && SAFETY_LINES[variant] ? variant : 'crisis';
    setProgress('Paused', 'Paused');
    void enqueue(async () => {
      appendNow(
        'msg msg--selene',
        `<p>${escapeHtml(SAFETY_LINES[v])}</p><p><a href="/support?variant=${encodeURIComponent(v)}"><b>Find support from a real person →</b></a></p><p class="note">We’ve paused here — this space isn’t the right support for what you’re carrying right now, and that matters more than the questionnaire.</p>`,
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

  // ── intake flow ───────────────────────────────────────────────────────
  async function startIntake(viaRestart: boolean) {
    answers = {};
    idx = 0;
    sessionId = null;
    lastNarrative = '';
    paused = false;
    resumeData = {};
    miniReportCache = null;
    miniReportViewPending = false;
    postTurns = 0;
    postHistory = [];
    awaitingPostChat = false;
    preReportTurns = 0;
    preReportHistory = [];
    reflectedMessageShown = false;
    exploredTopics.clear();
    interludedBoundaries.clear();
    disableReport();
    convoEl.innerHTML = '';
    chain = Promise.resolve();
    setProgress('—', 'Not started');
    void selene(
      '<p>Hello — I’m Selene. This is the Solitude module of Whole Self. I’ll show you a series of short statements; for each, tell me how true it feels for you. Then I’ll ask about a recent time you spent alone.</p><p>It takes about five minutes, and there are no right answers — high and low describe different relationships to solitude, not better or worse ones.</p><p>After each answer I’ll leave a small note on the research the statement draws from.</p>',
      viaRestart ? 200 : 420,
    );
    clearDock();
    dockButton('Begin', () => {
      clearDock();
      setProgress(`Statement 1 of ${ITEMS.length}`, 'In progress');
      if (saving && opts.persist) {
        void opts.persist.startSession().then((id) => {
          sessionId = id;
          if (!opts.persist!.available) {
            saving = false;
            setSessionNote('Saving unavailable right now — this session won’t be stored.');
          }
        });
      }
      askItem();
    });
  }

  function persistProgress() {
    if (saving && opts.persist && sessionId) {
      void opts.persist.saveProgress(
        sessionId, answers, idx,
        Object.keys(resumeData).length ? resumeData : undefined,
      );
    }
  }

  function persistComplete(result: EngineResult, narrative: string) {
    if (saving && opts.persist && sessionId) {
      void opts.persist.complete(
        sessionId, answers, result, narrative,
        resumeData.followup_answers,
        preReportHistory.slice(),
      ).then(() => {
        if (opts.persist!.available) {
          setSessionNote('Reflection saved to your account.');
          setProgress('Complete', 'Reflection saved');
        } else {
          setSessionNote('Saving failed — this reflection wasn’t stored.');
        }
      });
    }
  }

  function showPostQOrientation() {
    if (!opts.llm) { askNarrative(); return; }
    void selene(
      "<p>That's the last of the statements — thank you for staying with them. Before your Solitude reflection wraps, there are two short things, both in your own words this time rather than ratings.</p>",
      400,
    );
    void selene(
      "<p>First I'll ask a few follow-up questions — usually three — shaped by what you've just told me, so they're a little different for everyone; a sentence or two each is plenty. You can skip any of them, or stop early for a mini-reflection. When we're done, your Solitude mini-reflection will be ready.</p>",
      640,
    );
    void chain.then(() => askNarrative());
  }

  function askItem() {
    if (idx >= ITEMS.length) {
      showPostQOrientation();
      return;
    }

    // Between groups: a short Explore interlude (trivia + follow-up), then the
    // group's intro line, then its items. The interlude is fully skippable.
    if (GROUP_STARTS.includes(idx) && !interludedBoundaries.has(idx)) {
      interludedBoundaries.add(idx);
      exploreInterlude(() => askItem());
      return;
    }
    if (GROUP_INTRO[idx]) void selene(`<p>${escapeHtml(GROUP_INTRO[idx])}</p>`, 320);

    const item = ITEMS[idx];
    void selene(`<p class="msg__q">${escapeHtml(item.text)}</p>`, 360);
    clearDock();
    const row = document.createElement('div');
    row.className = 'likert';
    for (const [val, label] of LIKERT) {
      const btn = document.createElement('button');
      btn.className = 'likert__btn';
      btn.innerHTML = `<span class="likert__num">${val}</span><span class="likert__label">${label}</span>`;
      btn.onclick = () => {
        answers[item.id] = val;
        userSays(label);
        void eduNote(item.id);
        idx += 1;
        setProgress(
          idx < ITEMS.length ? `Statement ${idx + 1} of ${ITEMS.length}` : 'Narrative',
          'In progress',
        );
        persistProgress();
        askItem();
      };
      row.appendChild(btn);
    }
    dockEl.appendChild(row);
  }

  function askNarrative() {
    void selene(
      '<p>Your Social Timing results connect to a cross-module picture — alongside how you bond, adapt, and navigate conflict, the full pattern becomes clearer. What you share here is what brings it to life.</p>' +
      '<p>Now, in your own words: tell me about a recent time you spent alone — what it was like, what you did, and how you felt while it was happening. A few sentences is plenty.</p>',
    );
    dockTextarea('A recent time you spent alone…', 'Share with Selene', (text) => {
      userSays(text);
      clearDock();
      lastNarrative = text;
      void (async () => {
        // Wall 1 — first user free-text in the STI session; must clear before
        // any analysis is stored or any LLM generation begins.
        if (opts.gate) {
          try {
            const g = await opts.gate(text);
            if (g.route === 'safety') { safetyPause(g.variant); return; }
          } catch { /* gate unreachable — proceed deterministically */ }
        }
        resumeData = { phase: 'narrative', narrative: text };
        persistProgress();
        if (opts.llm && llmAvailable) {
          void llmJourney(text);
        } else {
          showScriptedResults(text);
        }
      })();
    });
  }

  // ── LLM journey (v2): adaptive follow-ups → bounded reflection ────────
  async function llmJourney(narrative: string) {
    const off = typingOn();
    let fu;
    try {
      fu = await opts.llm!.followups(answers, narrative);
    } catch (e) {
      noteLlmDown(e);
      off();
      showScriptedResults(narrative); // disabled or failed → scripted journey
      return;
    }
    off();
    if (fu.route === 'safety') {
      safetyPause(fu.variant);
      return;
    }

    const questions = fu.followups.slice(0, 3);
    const followupAnswers: string[] = [];
    resumeData = { phase: 'followups', narrative, followup_questions: questions.map((q) => q.question), followup_answers: [] };
    persistProgress();

    const askFollowup = (qi: number) => {
      if (paused) return;
      if (qi >= questions.length) {
        triggerMiniReport(narrative, followupAnswers);
        return;
      }
      void selene(`<p class="msg__q">${escapeHtml(questions[qi].question)}</p>`);
      void chain.then(() =>
        dockFollowupInput(
          qi,
          questions.length,
          (text) => {
            userSays(text);
            clearDock();
            void (async () => {
              try {
                const g = await opts.llm!.gate(text);
                if (g.route === 'safety') { safetyPause(g.variant); return; }
              } catch { /* gate unreachable → continue */ }
              followupAnswers.push(text);
              resumeData = { ...resumeData, followup_answers: [...followupAnswers] };
              persistProgress();
              askFollowup(qi + 1);
            })();
          },
          () => { clearDock(); askFollowup(qi + 1); },
          () => { triggerMiniReport(narrative, followupAnswers); },
        )
      );
    };
    askFollowup(0);
  }

  /** Instantly render the narrative + all answered Q&As into the convo (no typing delay). */
  function replayFollowupHistory(ref: StiResumeRef) {
    if (ref.narrative) {
      appendNow('msg msg--selene', '<p>Thank you. Now, in your own words: tell me about a recent time you spent alone — what it was like, what you did, and how you felt while it was happening. A few sentences is plenty.</p>');
      appendNow('msg msg--user', escapeHtml(ref.narrative));
    }
    const qs = ref.followup_questions ?? [];
    const as = ref.followup_answers ?? [];
    for (let i = 0; i < as.length; i++) {
      if (qs[i]) appendNow('msg msg--selene', `<p class="msg__q">${escapeHtml(qs[i])}</p>`);
      appendNow('msg msg--user', escapeHtml(as[i]));
    }
  }

  function resumeFollowups(ref: StiResumeRef) {
    const questions = (ref.followup_questions ?? []).map((q) => ({ question: q }));
    const followupAnswers = [...(ref.followup_answers ?? [])];
    const startAt = followupAnswers.length;
    const narrative = ref.narrative ?? lastNarrative;

    replayFollowupHistory(ref);
    if (startAt > 0 && startAt < questions.length) {
      void selene('<p>Welcome back — continuing where we left off.</p>', 320);
    }

    const askFollowup = (qi: number) => {
      if (paused) return;
      if (qi >= questions.length) {
        triggerMiniReport(narrative, followupAnswers);
        return;
      }
      void selene(`<p class="msg__q">${escapeHtml(questions[qi].question)}</p>`);
      void chain.then(() =>
        dockFollowupInput(
          qi,
          questions.length,
          (text) => {
            userSays(text);
            clearDock();
            void (async () => {
              try {
                const g = await opts.llm!.gate(text);
                if (g.route === 'safety') { safetyPause(g.variant); return; }
              } catch { /* gate unreachable */ }
              followupAnswers.push(text);
              resumeData = { ...resumeData, followup_answers: [...followupAnswers] };
              persistProgress();
              askFollowup(qi + 1);
            })();
          },
          () => { clearDock(); askFollowup(qi + 1); },
          () => { triggerMiniReport(narrative, followupAnswers); },
        )
      );
    };

    void chain.then(() => askFollowup(startAt));
  }

  /** Lock STI, start background mini-report generation, show nav dock. */
  function triggerMiniReport(narrative: string, followupAnswers: string[]) {
    clearDock();
    lockIntake();
    setProgress('Complete', 'STI complete');

    // Persist the lock flag immediately so a page reload sees the locked state.
    resumeData = { ...resumeData, mini_report_triggered: true };
    persistProgress();

    let engineResult: EngineResult;
    try {
      engineResult = run(answers, narrative);
    } catch {
      void selene('<p>Something went wrong scoring the exploration. Your answers are saved — you can start PFI from the dashboard.</p>', 320);
      void chain.then(() => {
        clearDock();
        const back = document.createElement('a');
        back.className = 'dock-btn dock-btn--ghost';
        back.href = '/dashboard';
        back.textContent = 'Back to dashboard';
        dockEl.appendChild(back);
      });
      return;
    }

    setReflectionNote('Mini-reflection ready — scroll up to view.');
    addViewReflectionBtn(() => {
      const reportEl = convoEl.querySelector('.report');
      if (reportEl) reportEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      else if (miniReportCache) showMiniReport();
    });
    void selene('<p>Your Solitude exploration is complete — thank you. Your mini-reflection is being prepared in the background.</p>', 320);

    void chain.then(() => {
      clearDock();
      const viewBtn = dockButton('View mini-reflection', () => {
        if (miniReportCache) {
          showMiniReport();
        } else {
          miniReportViewPending = true;
          viewBtn.textContent = 'Preparing…';
          viewBtn.disabled = true;
        }
      });
      const pfi = document.createElement('a');
      pfi.className = 'dock-btn dock-btn--ghost';
      pfi.href = '/pfi';
      pfi.textContent = 'Start PFI exploration';
      dockEl.appendChild(pfi);
      const back = document.createElement('a');
      back.className = 'dock-btn dock-btn--ghost';
      back.href = '/dashboard';
      back.textContent = 'Back to dashboard';
      dockEl.appendChild(back);
    });

    // Background: generate LLM prose, then call completeMini to persist.
    void (async () => {
      let reportText = engineResult.bounded_summary;
      if (opts.llm && llmAvailable) {
        try {
          const r = await opts.llm.report(answers, narrative);
          if (r.route !== 'safety') reportText = r.text;
        } catch (e) {
          noteLlmDown(e);
        }
      }
      miniReportCache = { engine: engineResult, text: reportText };
      // Save generated text into resume_ref so a reload reuses it without re-calling the LLM.
      resumeData = { ...resumeData, mini_report_text: reportText };
      persistProgress();
      if (saving && opts.persist && sessionId) {
        await opts.persist.completeMini(sessionId, engineResult, reportText, resumeData.followup_answers ?? undefined);
      }
      if (miniReportViewPending) {
        miniReportViewPending = false;
        showMiniReport();
      }
    })();
  }

  /** Render the cached mini-report score card + prose in one unbroken card. */
  function showMiniReport() {
    if (!miniReportCache) return;
    renderReportCard(miniReportCache.engine, renderProse(miniReportCache.text));
    void chain.then(() => {
      clearDock();
      const pfi = document.createElement('a');
      pfi.className = 'dock-btn';
      pfi.href = '/pfi';
      pfi.textContent = 'Start PFI exploration';
      dockEl.appendChild(pfi);
      const back = document.createElement('a');
      back.className = 'dock-btn dock-btn--ghost';
      back.href = '/dashboard';
      back.textContent = 'Back to dashboard';
      dockEl.appendChild(back);
    });
  }

  async function finishWithReflection(narrative: string, followupAnswers: string[]) {
    const off = typingOn();
    let r;
    try {
      r = await opts.llm!.reflect(answers, narrative, followupAnswers);
    } catch (e) {
      noteLlmDown(e);
      off();
      showScriptedResults(narrative);
      return;
    }
    off();
    if (r.route === 'safety') {
      safetyPause(r.variant);
      return;
    }
    setProgress('Complete', 'Complete (this session)');
    renderReportCard(r.engine, renderProse(r.text));
    void selene(
      '<p class="note">The numbers above come from the deterministic engine; Selene only phrases them. This is a reflection, not a verdict.</p>',
      350,
    );
    persistComplete(r.engine, narrative);
    enableReport();
    if (!saving) {
      void selene('<p class="note">This reflection wasn’t stored (saving is off for this session).</p>', 300);
    }
    offerContinue();
  }

  // ── Pre-report bounded chat (§A safety spec) ─────────────────────────
  // Up to 3 topic-bounded turns before the report is shown. Ephemeral — not
  // stored. Both walls on every turn. Closes gracefully after turn 3 or Skip.
  const MAX_PRE_TURNS = 3;

  function preReportChat(onDone: () => void) {
    if (!opts.llm || !llmAvailable || paused) { onDone(); return; }
    void selene(
      "<p>Before I put your reflection together — is there anything about your experience of solitude you'd like to add? You have up to three short turns, or you can skip.</p>",
      360,
    );
    void chain.then(() => promptPreReportTurn(onDone));
  }

  function promptPreReportTurn(onDone: () => void) {
    if (preReportTurns >= MAX_PRE_TURNS || paused) { onDone(); return; }
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 3;
    ta.placeholder = "Add anything you'd like…";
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
    resumeData = { ...resumeData, phase: 'pre_report_chat', pre_report_chat: [...preReportHistory] };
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

  async function generateReport() {
    if (!opts.llm || !lastNarrative) return;
    if (reportBtn) reportBtn.disabled = true;
    const off = typingOn();
    try {
      const r = await opts.llm.report(answers, lastNarrative);
      off();
      if (r.route === 'safety') {
        safetyPause(r.variant);
        return;
      }
      void selene(`<p class="msg__count">Your Solitude mini-reflection</p>${renderProse(r.text)}`, 600);
    } catch (e) {
      noteLlmDown(e);
      off();
      void selene('<p class="note">The report isn’t available right now — your reflection above stands on its own.</p>', 300);
    } finally {
      if (reportBtn) reportBtn.disabled = false;
    }
  }

  // ── scripted journey results (v1, also the LLM fallback) ─────────────
  function showScriptedResults(narrative: string) {
    let result;
    try {
      result = run(answers, narrative);
    } catch {
      void selene('<p>Something went wrong scoring that. Let’s start over.</p>');
      offerEnd();
      return;
    }
    setProgress('Complete', 'Complete (this session)');
    let proseHtml = renderProse(result.bounded_summary);
    if (result.followups.length) {
      const fu = result.followups.map((f) => `<li>${escapeHtml(f.question)}</li>`).join('');
      proseHtml += `<p><b>A few things you might sit with:</b></p><ul>${fu}</ul>`;
    }
    renderReportCard(result, proseHtml);
    persistComplete(result, narrative);
    if (!saving) {
      void selene('<p class="note">This reflection wasn’t stored (saving is off for this session).</p>', 400);
    }
    offerEnd();
  }

  /** Build the full report card HTML. Pass proseHtml to include it as a
   *  continuous prose section below the scores, separated by a rule. */
  function buildReportCardHtml(result: EngineResult, proseHtml?: string): string {
    const q = result.questionnaire;
    const xv = result.cross_validation;
    const caps = Object.entries(q.capacities)
      .map(([c, s]) => `<li><span>${escapeHtml(c)}</span><b>${s}/10</b></li>`)
      .join('');
    const prose = proseHtml ? `<div class="report__prose">${proseHtml}</div>` : '';
    return `<div class="report">
      <p class="report__score">${q.composite}<span>/50</span></p>
      <p class="report__band">${escapeHtml(q.band)}</p>
      <p class="report__desc">${escapeHtml(q.band_desc)}</p>
      <ul class="report__caps">${caps}</ul>
      <div class="report__sub">
        <p><b>Solitude variety:</b> ${escapeHtml(q.variety.orientation)}, used mainly in a ${escapeHtml(q.variety.dominant_use)} way; affect balance ${q.variety.affect_balance}/5.</p>
        <p><b>Self-regulation:</b> ${q.selfreg.score}/20 — ${escapeHtml(q.selfreg.label)}.</p>
        <p><b>Cross-check:</b> ${escapeHtml(xv.result)}.</p>
      </div>
      <p class="note" style="margin-top:0.6rem"><b>Big Five context:</b> ${escapeHtml(BIG_FIVE_NOTE)}</p>
      ${prose}
    </div>`;
  }

  function renderReportCard(result: EngineResult, proseHtml?: string): void {
    void selene(buildReportCardHtml(result, proseHtml), 700);
  }

  function startPostChat() {
    if (!opts.llm || !llmAvailable || paused) { endControls(); return; }
    void selene(
      '<p>Now that you\'ve seen your Solitude reflection — is there anything about your patterns or how you use time alone that you\'d like to explore further? You have up to three turns, or you can head to the dashboard.</p>',
      360,
    );
    void chain.then(() => promptPostTurn());
  }

  function promptPostTurn() {
    if (postTurns >= MAX_POST_TURNS || paused) { lockPostChat(); return; }
    clearDock();
    offerExploreButton();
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
    if (saving && opts.persist && sessionId && postHistory.length > 0) {
      void opts.persist.completePostChat(sessionId, postHistory.slice()).then(() => {
        if (opts.persist!.available) {
          setProgress('Complete', 'Reflection saved');
          setSessionNote('Reflection saved to your account.');
        }
      });
    }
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

  /** Back-compat name used across the scripted paths. */
  function offerEnd() {
    endControls();
  }

  function offerContinue() {
    if (awaitingPostChat) {
      awaitingPostChat = false;
      startPostChat();
    } else {
      endControls();
    }
  }

  // ── Explore Mode (curated "tell me more") ────────────────────────────
  // Deterministic: the paragraph + references are rendered VERBATIM from the
  // vetted KB; the model never authors the science or the citations. The only
  // free text is the user's follow-up answer, which passes Wall 1 (opts.gate)
  // before anything is stored as a self-portrait fact (spec §11).

  function availableExploreTopics(): ExploreTopic[] {
    return EXPLORE_TOPICS.filter((t) => !exploredTopics.has(t.id));
  }

  function enableExplore() {
    if (exploreBtn && availableExploreTopics().length) exploreBtn.disabled = false;
  }

  /** Where an Explore exchange returns to: the end controls, or the next group. */
  type ExploreReturn = { intro?: string; closeLabel: string; onClose: () => void };

  /** A single ghost button offering Explore at a natural break (if topics remain). */
  function offerExploreButton() {
    if (!paused && availableExploreTopics().length) {
      dockButton('Curious about the science?', () =>
        openExplore({
          intro: 'A few ideas from the science of solitude — tap one and I’ll tell you about it.',
          closeLabel: 'Not now',
          onClose: endControls,
        }),
        true,
      );
    }
  }

  /** A short trivia interlude between question groups; fully skippable. */
  function exploreInterlude(onContinue: () => void) {
    if (paused) return;
    if (!availableExploreTopics().length) {
      onContinue();
      return;
    }
    openExplore({
      intro: 'Before the next few — here’s something from the science you might enjoy. Tap one, or carry on.',
      closeLabel: 'Continue with the questions',
      onClose: onContinue,
    });
  }

  /** Show up to 3 curated topic chips — tap only, never free-text topic entry. */
  function openExplore(ret: ExploreReturn) {
    if (paused) return;
    const topics = availableExploreTopics().slice(0, 3);
    if (!topics.length) {
      ret.onClose();
      return;
    }
    if (ret.intro) void selene(`<p class="msg__q">${escapeHtml(ret.intro)}</p>`, 360);
    clearDock();
    const chips = document.createElement('div');
    chips.className = 'chips';
    for (const t of topics) {
      const chip = document.createElement('button');
      chip.className = 'chip';
      chip.textContent = t.title;
      chip.onclick = () => {
        clearDock();
        // Re-offer the remaining chips after this topic (without the intro line).
        void showExploreTopic(t, () => openExplore({ closeLabel: ret.closeLabel, onClose: ret.onClose }));
      };
      chips.appendChild(chip);
    }
    dockEl.appendChild(chips);
    dockButton(ret.closeLabel, () => ret.onClose(), true);
  }

  /** Render a topic's paragraph + references (verbatim), then its follow-up. */
  async function showExploreTopic(topic: ExploreTopic, onDone: () => void) {
    exploredTopics.add(topic.id); // shown once; skipping won't re-offer it
    const refs = topic.references.map((r) => `<li>${escapeHtml(r)}</li>`).join('');
    void selene(
      `<p>${escapeHtml(topic.paragraph)}</p>` +
        `<p class="refs-label">Where this comes from</p>` +
        `<ul class="refs">${refs}</ul>`,
      460,
    );
    void selene(`<p class="msg__q">${escapeHtml(topic.elicitation_followup)}</p>`, 360);
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 3;
    ta.placeholder = 'In your own words… (or skip)';
    dockEl.appendChild(ta);
    const submit = () => {
      const text = ta.value.trim();
      if (!text) {
        ta.focus();
        return;
      }
      void handleExploreAnswer(topic, text, onDone);
    };
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        submit();
      }
    });
    dockButton('Share with Selene', submit);
    dockButton('Skip', () => onDone(), true);
  }

  const EXPLORE_ACKS = ['Thank you — noted.', 'Got it.', 'Understood. Thank you for telling me.'];

  async function handleExploreAnswer(topic: ExploreTopic, text: string, onDone: () => void) {
    userSays(text);
    clearDock();

    // Wall 1 on the free-text answer, before anything is stored. If the gate is
    // unreachable we treat it as unverifiable: do not store, continue gently.
    let verified = false;
    if (opts.gate) {
      try {
        const g = await opts.gate(text);
        if (g.route === 'safety') {
          safetyPause(g.variant);
          return;
        }
        verified = true;
      } catch {
        verified = false;
      }
    }

    // Store as a user-stated fact, only with profiling consent (spec §11).
    if (verified && opts.portrait) {
      try {
        if (profilingConsent === null) profilingConsent = await opts.portrait.getProfilingConsent();
        if (profilingConsent) await opts.portrait.addFact(exploreKey(topic.id), text);
      } catch {
        /* storage is best-effort; it never blocks the conversation */
      }
    }

    void selene(`<p>${EXPLORE_ACKS[Math.floor(Math.random() * EXPLORE_ACKS.length)]}</p>`, 320);
    onDone();
  }
}
