/**
 * roomUi — all dynamic behaviour for the reading-room app surface.
 *
 * Drives the scripted, deterministic STI intake inside the RoomShell markup:
 * simulated streaming (typing indicator + sequential reveal — real token
 * streaming arrives with the v2 LLM), the provenance/educational note after
 * each answer (option (a), faithful to the v1 instrument), sidebar
 * progress/status, the room-only light/dark theme (persisted), restart and
 * log out. Scoring is entirely the verified deterministic engine — no LLM.
 *
 * Persistence (optional adapter): consent-first (§11 — Selene asks plainly
 * before anything is saved), progress saved after every answer, completion
 * stored as a `reflected` run + narrative row, and on return Selene resumes
 * mid-intake or greets with the stored reflection. Any persistence failure
 * degrades silently to an ephemeral session — saving never blocks the intake.
 */
import { CORE_ITEMS, VARIETY_ITEMS, SELFREG_ITEMS, run, bandFor, type Answers } from './engine';
import { PROVENANCE } from './provenance';
import type { PersistenceAdapter, SessionRow } from './persistence';

export interface RoomOptions {
  email: string;
  onLogout: () => void | Promise<void>;
  /** Optional persistence adapter; omitted → ephemeral session. */
  persist?: PersistenceAdapter;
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
  const sessionNoteEl = $('side-session-note');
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

  let answers: Answers = {};
  let idx = 0;
  let sessionId: string | null = null;
  let saving = false; // consent given AND adapter usable

  function setProgress(text: string, status: string) {
    progressEl.textContent = text;
    statusEl.textContent = status;
  }

  function setSessionNote(text: string) {
    sessionNoteEl.textContent = text;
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
    offerEnd();
  }

  // ── intake flow ───────────────────────────────────────────────────────
  async function startIntake(viaRestart: boolean) {
    answers = {};
    idx = 0;
    sessionId = null;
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
    clearDock();
    const ta = document.createElement('textarea');
    ta.className = 'narrative-input';
    ta.rows = 5;
    ta.placeholder = 'A recent time you spent alone…';
    dockEl.appendChild(ta);
    dockButton('Share with Selene', () => {
      const text = ta.value.trim();
      if (!text) {
        ta.focus();
        return;
      }
      userSays(text);
      clearDock();
      showResults(text);
    });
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

    if (!saving) {
      void selene('<p class="note">This reflection wasn’t stored (saving is off for this session).</p>', 400);
    }
    offerEnd();
  }

  function offerEnd() {
    clearDock();
    const back = document.createElement('a');
    back.className = 'dock-btn dock-btn--ghost';
    back.href = '/dashboard';
    back.textContent = 'Back to dashboard';
    dockEl.appendChild(back);
    dockButton('Start over', () => void startIntake(true), true);
  }
}
