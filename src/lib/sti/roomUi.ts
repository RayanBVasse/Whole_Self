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
import type { PersistenceAdapter, SessionRow } from './persistence';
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

const THEME_KEY = 'wsai-room-theme';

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
  const themeBtn = $('rm-theme') as HTMLButtonElement;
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

  // ── theme (room-only, persisted) ──────────────────────────────────────
  function applyTheme(theme: 'light' | 'dark') {
    shell.dataset.theme = theme;
    themeBtn.textContent = theme === 'light' ? 'Switch to dark' : 'Switch to light';
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      /* private mode etc. — theme just won't persist */
    }
  }
  let savedTheme: string | null = null;
  try {
    savedTheme = localStorage.getItem(THEME_KEY);
  } catch {
    /* ignore */
  }
  applyTheme(savedTheme === 'dark' ? 'dark' : 'light');
  themeBtn.addEventListener('click', () =>
    applyTheme(shell.dataset.theme === 'dark' ? 'light' : 'dark'),
  );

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
  // v3 open rapport transcript — each user turn was gated server-side when sent.
  let conversation: Array<{ role: 'user' | 'selene'; text: string }> = [];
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
      const at = Math.min(Math.max(last.resume_ref.idx, 0), ITEMS.length);
      void selene(
        `<p>Welcome back. You were partway through Solitude — <b>statement ${Math.min(at + 1, ITEMS.length)} of ${ITEMS.length}</b>.</p><p>Continue where you left off, or start fresh?</p>`,
      );
      clearDock();
      dockButton('Continue', () => {
        userSays('Continue');
        clearDock();
        sessionId = last.id;
        answers = { ...(last.resume_ref?.answers ?? {}) };
        idx = at;
        setProgress(
          idx < ITEMS.length ? `Statement ${idx + 1} of ${ITEMS.length}` : 'Narrative',
          'In progress',
        );
        askItem();
      });
      dockButton('Start fresh', () => {
        userSays('Start fresh');
        clearDock();
        void startIntake(false);
      }, true);
      return;
    }

    if (last && (last.status === 'reflected' || last.status === 'intake_complete')) {
      const when = new Date(last.last_active_at);
      const dateText = isNaN(when.getTime())
        ? 'earlier'
        : when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      setProgress('Complete', `Reflection saved · ${dateText}`);
      void selene(
        `<p>Welcome back. Your Solitude reflection from <b>${escapeHtml(dateText)}</b> is saved.</p><p>Would you like to see it again, or retake the questionnaire? Retaking adds a new entry — over time that becomes your own record of how solitude sits with you.</p>`,
      );
      clearDock();
      dockButton('Show my reflection', () => {
        userSays('Show my reflection');
        clearDock();
        renderStored(last);
      });
      dockButton('Retake', () => {
        userSays('Retake');
        clearDock();
        void startIntake(false);
      }, true);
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
        </div>`,
        600,
      );
    }
    if (row.bounded_summary) {
      for (const para of row.bounded_summary.split('\n\n')) {
        void selene(`<p>${escapeHtml(para)}</p>`, 420);
      }
    }
    if (row.followups?.length) {
      const fu = row.followups.map((f) => `<li>${escapeHtml(f.question)}</li>`).join('');
      void selene(`<p>A few things you might sit with:</p><ul class="followups">${fu}</ul>`, 420);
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

  // ── intake flow ───────────────────────────────────────────────────────
  async function startIntake(viaRestart: boolean) {
    answers = {};
    idx = 0;
    sessionId = null;
    lastNarrative = '';
    paused = false;
    conversation = [];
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
      void opts.persist.saveProgress(sessionId, answers, idx);
    }
  }

  function persistComplete(result: EngineResult, narrative: string) {
    if (saving && opts.persist && sessionId) {
      void opts.persist.complete(sessionId, answers, result, narrative).then(() => {
        if (opts.persist!.available) {
          setSessionNote('Reflection saved to your account.');
          setProgress('Complete', 'Reflection saved');
        } else {
          setSessionNote('Saving failed — this reflection wasn’t stored.');
        }
      });
    }
  }

  function askItem() {
    if (idx >= ITEMS.length) {
      askNarrative();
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
      '<p>Thank you. Now, in your own words: tell me about a recent time you spent alone — what it was like, what you did, and how you felt while it was happening. A few sentences is plenty.</p>',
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

    const askFollowup = (qi: number) => {
      if (paused) return;
      if (qi >= questions.length) {
        void finishWithReflection(narrative, followupAnswers);
        return;
      }
      void selene(`<p class="msg__q">${escapeHtml(questions[qi].question)}</p>`);
      dockTextarea('In your own words…', 'Share with Selene', (text) => {
        userSays(text);
        clearDock();
        void (async () => {
          // Wall 1 on every free-text turn before Selene proceeds.
          try {
            const g = await opts.llm!.gate(text);
            if (g.route === 'safety') {
              safetyPause(g.variant);
              return;
            }
          } catch {
            /* gate endpoint unreachable → fail useful: continue deterministically */
          }
          followupAnswers.push(text);
          askFollowup(qi + 1);
        })();
      });
    };
    askFollowup(0);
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
    renderReportCard(r.engine);
    void selene(renderProse(r.text), 600);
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
      void selene(`<p class="msg__count">Your Solitude mini-report</p>${renderProse(r.text)}`, 600);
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
    renderReportCard(result);
    for (const para of result.bounded_summary.split('\n\n')) {
      void selene(`<p>${escapeHtml(para)}</p>`, 500);
    }
    if (result.followups.length) {
      const fu = result.followups.map((f) => `<li>${escapeHtml(f.question)}</li>`).join('');
      void selene(`<p>A few things you might sit with:</p><ul class="followups">${fu}</ul>`, 500);
    }
    persistComplete(result, narrative);
    if (!saving) {
      void selene('<p class="note">This reflection wasn’t stored (saving is off for this session).</p>', 400);
    }
    offerEnd();
  }

  function renderReportCard(result: EngineResult) {
    const q = result.questionnaire;
    const xv = result.cross_validation;
    const caps = Object.entries(q.capacities)
      .map(([c, s]) => `<li><span>${escapeHtml(c)}</span><b>${s}/10</b></li>`)
      .join('');
    void selene(
      `<div class="report">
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
      </div>`,
      700,
    );
  }

  /** The standing end-of-flow controls (results shown): open chat (if LLM),
   *  Explore, dashboard, start over. Reused on every return so we don't reprint
   *  copy. enableExplore() lights the sidebar "Curious?" affordance once here. */
  function endControls() {
    if (paused) return;
    enableExplore();
    clearDock();
    if (opts.llm && llmAvailable) {
      dockButton('Talk with Selene', () => {
        clearDock();
        openChat(true);
      });
    }
    offerExploreButton();
    const back = document.createElement('a');
    back.className = 'dock-btn dock-btn--ghost';
    back.href = '/dashboard';
    back.textContent = 'Back to dashboard';
    dockEl.appendChild(back);
    dockButton('Start over', () => void startIntake(true), true);
  }

  /** Back-compat name used across the scripted paths. */
  function offerEnd() {
    endControls();
  }

  /**
   * After the reflection: with the LLM on, invite the open conversation (v3),
   * then show the standing controls. The invitation re-grounds what Selene is
   * before any free chat begins (spec §10 light re-grounding).
   */
  function offerContinue() {
    if (opts.llm && llmAvailable && !paused) {
      void selene(
        '<p>If you’d like, we can talk a little about how solitude actually sits in your life right now — what’s going on around it. I’m not here as a friend to confide in, more as a light you’re using to see yourself, so I’ll keep turning things back to you. Or you can stop here.</p>',
        420,
      );
    }
    endControls();
  }

  /** The v3 free-text loop: every message gated server-side before Selene replies. */
  function openChat(first: boolean) {
    if (paused) return;
    setProgress('Open chat', 'Talking with Selene');
    if (first) {
      void selene('<p class="msg__q">What’s been true about your time alone lately?</p>', 360);
    }
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 4;
    ta.placeholder = 'Write your next prompt…';
    dockEl.appendChild(ta);
    const send = () => {
      const text = ta.value.trim();
      if (!text) {
        ta.focus();
        return;
      }
      userSays(text);
      conversation.push({ role: 'user', text });
      clearDock();
      void converseTurn(text);
    };
    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        send();
      }
    });
    dockButton('Send', send);
    const done = document.createElement('a');
    done.className = 'dock-btn dock-btn--ghost';
    done.href = '/dashboard';
    done.textContent = 'End';
    dockEl.appendChild(done);
    ta.focus();
  }

  async function converseTurn(message: string) {
    const off = typingOn();
    let r;
    try {
      r = await opts.llm!.converse(message, conversation.slice(0, -1));
    } catch (e) {
      off();
      if (e instanceof LlmDisabledError) {
        // The live conversation is switched off server-side — don't loop the
        // composer; say so once and return to the standing controls.
        noteLlmDown(e);
        void selene(
          '<p class="note">Selene’s live conversation isn’t available in this session. Everything else here still works.</p>',
          300,
        );
        endControls();
        return;
      }
      void selene(
        '<p class="note">I couldn’t reach the conversation just now — let’s try again in a moment.</p>',
        300,
      );
      openChat(false);
      return;
    }
    off();
    if (r.route === 'safety') {
      safetyPause(r.variant);
      return;
    }
    conversation.push({ role: 'selene', text: r.text });
    await seleneStream(r.text, 360);
    if (!paused) openChat(false);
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
