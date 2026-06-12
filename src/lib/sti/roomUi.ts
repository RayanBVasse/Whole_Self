/**
 * roomUi — all dynamic behaviour for the reading-room app surface.
 *
 * Drives the scripted, deterministic STI intake inside the RoomShell markup:
 * simulated streaming (typing indicator + sequential message reveal — real
 * token streaming arrives with the v2 LLM), the provenance/educational note
 * after each answer (option (a), faithful to the v1 instrument), sidebar
 * progress/status, the room-only light/dark theme (persisted), restart and
 * log out. Scoring is entirely the verified deterministic engine — no LLM.
 */
import { CORE_ITEMS, VARIETY_ITEMS, SELFREG_ITEMS, run, type Answers } from './engine';
import { PROVENANCE } from './provenance';

export interface RoomOptions {
  email: string;
  onLogout: () => void | Promise<void>;
  /** Skip streaming delays (used by automated verification). */
  fast?: boolean;
}

const THEME_KEY = 'wsai-room-theme';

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
  const restartBtn = $('side-restart') as HTMLButtonElement;

  emailEl.textContent = opts.email;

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
  let saved: string | null = null;
  try {
    saved = localStorage.getItem(THEME_KEY);
  } catch {
    /* ignore */
  }
  applyTheme(saved === 'dark' ? 'dark' : 'light');
  themeBtn.addEventListener('click', () =>
    applyTheme(shell.dataset.theme === 'dark' ? 'light' : 'dark'),
  );

  logoutBtn.addEventListener('click', () => void opts.onLogout());
  restartBtn.addEventListener('click', () => startIntake());

  // ── conversation helpers (simulated streaming) ────────────────────────
  const escapeHtml = (s: unknown) =>
    String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

  const scrollDown = () =>
    window.scrollTo({ top: document.body.scrollHeight, behavior: opts.fast ? 'auto' : 'smooth' });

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
      appendNow('msg msg--selene', `<span class="msg__who">Selene</span>${html}`);
    });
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
    enqueue(async () => {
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

  // ── intake state machine ──────────────────────────────────────────────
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

  let answers: Answers = {};
  let idx = 0;

  function setProgress(text: string, status: string) {
    progressEl.textContent = text;
    statusEl.textContent = status;
  }

  function startIntake() {
    answers = {};
    idx = 0;
    convoEl.innerHTML = '';
    chain = Promise.resolve();
    setProgress('—', 'Not started');
    void selene(
      '<p>Hello — I’m Selene. This is the Solitude module of Whole Self. I’ll show you a series of short statements; for each, tell me how true it feels for you. Then I’ll ask about a recent time you spent alone.</p><p>It takes about five minutes, and there are no right answers — high and low describe different relationships to solitude, not better or worse ones.</p><p>After each answer I’ll leave a small note on the research the statement draws from.</p>',
    );
    clearDock();
    const b = document.createElement('button');
    b.className = 'dock-btn';
    b.textContent = 'Begin';
    b.onclick = () => {
      clearDock();
      setProgress(`Statement 1 of ${ITEMS.length}`, 'In progress');
      askItem();
    };
    dockEl.appendChild(b);
  }

  function askItem() {
    if (idx === 10) void selene('<p>Now a few about the texture of your time alone.</p>', 320);
    if (idx === 15) void selene('<p>And a few about what you do with difficult feelings when you’re alone.</p>', 320);

    if (idx >= ITEMS.length) {
      askNarrative();
      return;
    }
    const item = ITEMS[idx];
    void selene(
      `<p class="msg__count">Statement ${idx + 1} of ${ITEMS.length}</p><p class="msg__q">${escapeHtml(item.text)}</p>`,
      360,
    );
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
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 5;
    ta.placeholder = 'A recent time you spent alone…';
    const b = document.createElement('button');
    b.className = 'dock-btn';
    b.textContent = 'Share with Selene';
    b.onclick = () => {
      const text = ta.value.trim();
      if (!text) {
        ta.focus();
        return;
      }
      userSays(text);
      clearDock();
      showResults(text);
    };
    dockEl.appendChild(ta);
    dockEl.appendChild(b);
  }

  function showResults(narrative: string) {
    let result;
    try {
      result = run(answers, narrative);
    } catch {
      void selene('<p>Something went wrong scoring that. Let’s start over.</p>');
      offerEnd();
      return;
    }
    const q = result.questionnaire;
    const xv = result.cross_validation;
    setProgress('Complete', 'Complete (this session)');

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
      </div>`,
      700,
    );

    for (const para of result.bounded_summary.split('\n\n')) {
      void selene(`<p>${escapeHtml(para)}</p>`, 500);
    }

    if (result.followups.length) {
      const fu = result.followups.map((f) => `<li>${escapeHtml(f.question)}</li>`).join('');
      void selene(`<p>A few things you might sit with:</p><ul class="followups">${fu}</ul>`, 500);
    }

    void selene('<p class="note">This reflection isn’t saved yet — saving and resuming arrive in the next update.</p>', 400);
    offerEnd();
  }

  function offerEnd() {
    clearDock();
    const back = document.createElement('a');
    back.className = 'dock-btn dock-btn--ghost';
    back.href = '/dashboard';
    back.textContent = 'Back to dashboard';
    const again = document.createElement('button');
    again.className = 'dock-btn dock-btn--ghost';
    again.textContent = 'Start over';
    again.onclick = () => startIntake();
    dockEl.appendChild(back);
    dockEl.appendChild(again);
  }

  startIntake();
}
