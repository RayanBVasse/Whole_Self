/**
 * STI (Solitude Tolerance Index) scoring engine — TypeScript port.
 *
 * Faithful port of `sti_engine.py` (the reference of record). Deterministic;
 * NO LLM in the scoring path. Behaviour is guarded by:
 *   - the 3 demo profiles (tests/sti/engine.demo.test.ts)
 *   - differential parity vs the Python engine over a corpus
 *     (tests/sti/differential.test.ts)
 *
 * Do not "improve" the logic here. Change the Python engine first, re-run its
 * checks, then re-port and re-pass parity.
 */

export const ENGINE_VERSION = '0.1.0';

// ─────────────────────────────────────────────────────────────────────────
// Python-compatible round (round-half-to-even), matching CPython round(x, n).
// ─────────────────────────────────────────────────────────────────────────
export function pyRound(x: number, ndigits = 0): number {
  if (!isFinite(x)) return x;
  const m = 10 ** ndigits;
  const v = x * m;
  const floor = Math.floor(v);
  const diff = v - floor;
  let r: number;
  if (Math.abs(diff - 0.5) < 1e-9) {
    // exact half → round to even
    r = floor % 2 === 0 ? floor : floor + 1;
  } else {
    r = Math.round(v);
  }
  return r / m;
}

// ─────────────────────────────────────────────────────────────────────────
// 1. Item bank
// ─────────────────────────────────────────────────────────────────────────
type CoreItem = { cap: string; id: string; text: string; reverse: boolean };
export const CORE_ITEMS: CoreItem[] = [
  { cap: 'Presence With Self', id: 'PWS1', text: "When I'm alone with nothing to do, I can sit with my own thoughts without reaching for a distraction.", reverse: false },
  { cap: 'Presence With Self', id: 'PWS2', text: 'Being alone with my own mind feels comfortable, not something I need to escape.', reverse: false },
  { cap: 'Emotional Self-Regulation', id: 'ESR1', text: "When I'm upset and alone, I can settle myself without needing someone else to calm me down.", reverse: false },
  { cap: 'Emotional Self-Regulation', id: 'ESR2', text: 'I can move through difficult feelings on my own without them spiralling.', reverse: false },
  { cap: 'Autonomy of Identity', id: 'AOI1', text: 'I feel like a complete person even when no one is around to see or respond to me.', reverse: false },
  { cap: 'Autonomy of Identity', id: 'AOI2', text: "My sense of who I am holds steady when I'm not being reflected back by others.", reverse: false },
  { cap: 'Behavioural Stability', id: 'BS1', text: "When I'm alone for a stretch of time, my routines (sleep, meals, activity) stay coherent.", reverse: false },
  { cap: 'Behavioural Stability', id: 'BS2', text: "Time alone doesn't cause my daily structure to fall apart.", reverse: false },
  { cap: 'Existential Comfort', id: 'EC1', text: 'Solitude feels like a meaningful state to me, not an empty or wasted one.', reverse: false },
  { cap: 'Existential Comfort', id: 'EC2', text: "When I'm alone, I experience it as valuable rather than something to endure.", reverse: false },
];

type SubItem = { id: string; text: string; reverse: boolean };
export const VARIETY_ITEMS: SubItem[] = [
  { id: 'SV1', text: 'Most of my time alone is chosen by me, rather than imposed by circumstances.', reverse: false },
  { id: 'SV2', text: 'I use solitude for reflection, creativity, or contemplation.', reverse: false },
  { id: 'SV3', text: 'I use solitude to rest and recover my energy.', reverse: false },
  { id: 'SV4', text: 'Time alone usually leaves me feeling restored or content.', reverse: false },
  { id: 'SV5', text: 'Time alone usually leaves me feeling lonely or restless.', reverse: true },
];

export const SELFREG_ITEMS: SubItem[] = [
  { id: 'SR1', text: 'When my emotions feel like too much, I deliberately seek time alone to regulate them.', reverse: false },
  { id: 'SR2', text: "Being alone helps me down-regulate when I'm over-stimulated or anxious.", reverse: false },
  { id: 'SR3', text: 'After difficult social situations, time alone helps me reset.', reverse: false },
  { id: 'SR4', text: "When I'm alone with hard feelings, I mostly just wait for them to pass rather than working through them.", reverse: true },
];

// ─────────────────────────────────────────────────────────────────────────
// 2. Bands
// ─────────────────────────────────────────────────────────────────────────
type Band = [number, number, string, string];
export const BANDS: Band[] = [
  [10, 15, 'Low tolerance', 'Solitude is currently experienced as unsafe or empty.'],
  [16, 25, 'Fragile tolerance', 'Solitude is survivable with scaffolding and structure.'],
  [26, 35, 'Structured tolerance', 'You function alone when you have structure to hold the time.'],
  [36, 45, 'High tolerance', 'Solitude is stabilising rather than depleting.'],
  [46, 50, 'Monastic temperament', 'Solitude is a deeply generative state for you.'],
];

export function bandFor(score: number): { name: string; desc: string; lo: number | null; hi: number | null } {
  for (const [lo, hi, name, desc] of BANDS) {
    if (lo <= score && score <= hi) return { name, desc, lo, hi };
  }
  return { name: 'Out of range', desc: '', lo: null, hi: null };
}

// ─────────────────────────────────────────────────────────────────────────
// 3. Narrative lexicons
// ─────────────────────────────────────────────────────────────────────────
const SOLITUDE_LEXICON = [
  'alone', 'by myself', 'on my own', 'solitude', 'solitary', 'quiet', 'quietness',
  'silence', 'silent', 'stillness', 'still', 'peace', 'peaceful', 'retreat',
  'withdraw', 'withdrawal', 'contemplation', 'contemplate', 'reflect', 'reflection',
  'time alone', 'to myself', 'no one around', 'empty house', 'the quiet',
];
const AFFECT_POS = [
  'restored', 'restore', 'calm', 'calming', 'content', 'contentment', 'peace',
  'peaceful', 'recharged', 'recharge', 'comfortable', 'comfort', 'free', 'freedom',
  'clear', 'clarity', 'grounded', 'refreshed', 'relief', 'relieved', 'enjoy',
  'enjoyed', 'glad', 'settled', 'ease', 'at ease', 'relaxed', 'relax', 'centered',
  'centred', 'rest', 'rested', 'renewed',
];
const AFFECT_NEG = [
  'lonely', 'loneliness', 'empty', 'emptiness', 'restless', 'restlessness',
  'anxious', 'anxiety', 'bored', 'boredom', 'panic', 'panicked', 'sad', 'sadness',
  'isolated', 'isolation', 'trapped', 'uneasy', 'unease', 'dread', 'numb',
  'agitated', 'on edge', 'unsettled', 'hollow', 'ache', 'aching', 'miss', 'missed',
];

function tokens(text: string): string[] {
  return text.toLowerCase().match(/[a-z']+/g) ?? [];
}

/** Non-overlapping occurrence count (matches Python str.count). */
function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let pos = haystack.indexOf(needle);
  while (pos !== -1) {
    count += 1;
    pos = haystack.indexOf(needle, pos + needle.length);
  }
  return count;
}

function countPhrases(text: string, lexicon: string[]): { count: number; hits: Array<[string, number]> } {
  const low = ' ' + text.toLowerCase().replace(/[^a-z']+/g, ' ') + ' ';
  let count = 0;
  const hits: Array<[string, number]> = [];
  for (const term of lexicon) {
    const n = countOccurrences(low, ' ' + term + ' ');
    if (n) {
      count += n;
      hits.push([term, n]);
    }
  }
  return { count, hits };
}

export interface NarrativeAnalysis {
  n_tokens: number;
  solitude_density_per100: number;
  solitude_hits: Array<[string, number]>;
  pos_count: number;
  pos_hits: Array<[string, number]>;
  neg_count: number;
  neg_hits: Array<[string, number]>;
  affect_total: number;
  affect_positivity: number | null;
}

export function analyseNarrative(text: string): NarrativeAnalysis {
  const toks = tokens(text);
  const nTok = Math.max(toks.length, 1);
  const sol = countPhrases(text, SOLITUDE_LEXICON);
  const pos = countPhrases(text, AFFECT_POS);
  const neg = countPhrases(text, AFFECT_NEG);
  const affectTotal = pos.count + neg.count;
  const affectPositivity = affectTotal ? pos.count / affectTotal : null;
  return {
    n_tokens: toks.length,
    solitude_density_per100: pyRound((100 * sol.count) / nTok, 2),
    solitude_hits: sol.hits,
    pos_count: pos.count,
    pos_hits: pos.hits,
    neg_count: neg.count,
    neg_hits: neg.hits,
    affect_total: affectTotal,
    affect_positivity: affectPositivity,
  };
}

// ─────────────────────────────────────────────────────────────────────────
// 4. Scoring
// ─────────────────────────────────────────────────────────────────────────
export type Answers = Record<string, number | null | undefined>;

function val(ans: Answers, id: string, reverse: boolean): number {
  const raw = ans[id];
  if (raw === null || raw === undefined) throw new Error(`Missing answer for item ${id}`);
  const v = Math.trunc(Number(raw));
  if (!(v >= 1 && v <= 5)) throw new Error(`Item ${id} out of range: ${v}`);
  return reverse ? 6 - v : v;
}

export interface Variety {
  chosen_vs_imposed: number;
  contemplative_use: number;
  restorative_use: number;
  affect_balance: number;
  raw: Record<string, number>;
  dominant_use: string;
  orientation: string;
}
export interface SelfReg { score: number; pct: number; label: string }
export interface Questionnaire {
  composite: number;
  band: string;
  band_desc: string;
  band_range: [number | null, number | null];
  capacities: Record<string, number>;
  variety: Variety;
  selfreg: SelfReg;
}

export function scoreQuestionnaire(ans: Answers): Questionnaire {
  const capScores: Record<string, number> = {};
  let composite = 0;
  for (const { cap, id, reverse } of CORE_ITEMS) {
    const v = val(ans, id, reverse);
    if (!(cap in capScores)) capScores[cap] = 0;
    capScores[cap] += v;
    composite += v;
  }
  const band = bandFor(composite);

  const sv: Record<string, number> = {};
  for (const { id, reverse } of VARIETY_ITEMS) sv[id] = val(ans, id, reverse);
  const variety: Variety = {
    chosen_vs_imposed: sv.SV1,
    contemplative_use: sv.SV2,
    restorative_use: sv.SV3,
    affect_balance: pyRound((sv.SV4 + sv.SV5) / 2, 1),
    raw: sv,
    dominant_use:
      sv.SV2 > sv.SV3 ? 'contemplative' : sv.SV3 > sv.SV2 ? 'restorative' : 'balanced (contemplative + restorative)',
    orientation: sv.SV1 >= 4 ? 'chosen / agentic' : sv.SV1 === 3 ? 'mixed' : 'largely imposed',
  };

  const srvals = SELFREG_ITEMS.map(({ id, reverse }) => val(ans, id, reverse));
  const srScore = srvals.reduce((a, b) => a + b, 0);
  const srPct = (srScore - 4) / 16; // raw
  const srLabel =
    srPct >= 0.66 ? 'active use of solitude for regulation' :
    srPct >= 0.4 ? 'mixed — sometimes uses, sometimes endures' :
    'tends to endure rather than use solitude';

  return {
    composite,
    band: band.name,
    band_desc: band.desc,
    band_range: [band.lo, band.hi],
    capacities: capScores,
    variety,
    selfreg: { score: srScore, pct: pyRound(srPct, 2), label: srLabel },
  };
}

// ─────────────────────────────────────────────────────────────────────────
// 4b. Guided elicitor — deterministic adaptive follow-ups
// ─────────────────────────────────────────────────────────────────────────
export const MAX_FOLLOWUPS = 3;

export interface Followup { priority: number; id: string; question: string; reason: string }

// Capacity-level probes (priority 5, dynamic — keyed by capacity name).
const CAP_PROBES: Record<string, [string, string]> = {
  'Presence With Self':        ["When the quiet gets uncomfortable, what's usually the first thing you reach for?",                         'Presence-With-Self scored low'],
  'Emotional Self-Regulation': ["When you're alone and a feeling gets bigger than you expected, what happens next for you?",                'Emotional-Self-Regulation scored low'],
  'Autonomy of Identity':      ["When no one's around to respond to you, does your sense of who you are stay steady, or get hazier?",       'Autonomy-of-Identity scored low'],
  'Behavioural Stability':     ['Over a longer stretch alone, what happens to your routines — meals, sleep, the shape of the day?',          'Behavioural-Stability scored low'],
  'Existential Comfort':       ["When you're alone, does the time feel like it's for something, or more like waiting?",                      'Existential-Comfort scored low'],
};

// Decision table — static rules evaluated against (n, q) signals.
// Each row fires independently; all that match are collected, then sorted by
// priority and truncated to MAX_FOLLOWUPS. Conditions within priority-4 are
// mutually exclusive by construction (no affect overlap possible).
type FollowupSignal = { n: NarrativeAnalysis; q: Questionnaire };
interface FollowupRule {
  priority: number;
  id: string;
  question: string;
  reason: string;
  when(s: FollowupSignal): boolean;
}

const FOLLOWUP_TABLE: FollowupRule[] = [
  // ── P1: questionnaire ↔ narrative divergence ──────────────────────────
  {
    priority: 1, id: 'D_div',
    question: 'Your answers suggest solitude usually steadies you, and this account carries some strain too. How do you hold both of those together?',
    reason: 'questionnaire reads high-tolerance, but opening text leans negative-affect',
    when: ({ n, q }) =>
      n.affect_total >= 2 && n.solitude_density_per100 >= 1.0 &&
      q.composite >= 36 && n.pos_count / n.affect_total <= 0.34,
  },
  {
    priority: 1, id: 'D_div_rev',
    question: 'Your answers suggest solitude is often hard, and this account reads more at-ease. What was different about this time?',
    reason: 'questionnaire reads low-tolerance, but opening text leans positive-affect',
    when: ({ n, q }) =>
      n.affect_total >= 2 && n.solitude_density_per100 >= 1.0 &&
      q.composite <= 25 && n.pos_count / n.affect_total >= 0.66,
  },

  // ── P2: narrative too brief to read ───────────────────────────────────
  {
    priority: 2, id: 'T_short',
    question: 'Could you take me into one specific moment from that time — where you were, what you were doing, what you noticed?',
    reason: 'opening was brief; a concrete scene gives the analysis something to read',
    when: ({ n }) => n.n_tokens < 40,
  },

  // ── P3: solitude present but emotionally flat ──────────────────────────
  {
    priority: 3, id: 'T_noaffect',
    question: 'You described what you did during that time — what was the emotional texture of it, moment to moment?',
    reason: 'solitude described, but almost no feeling-words used',
    when: ({ n }) => n.solitude_density_per100 >= 1.0 && n.affect_total === 0,
  },

  // ── P4: affect texture (mutually exclusive — at most one fires) ────────
  {
    priority: 4, id: 'T_mixed',
    question: 'There seem to be two currents in what you wrote — some ease and some strain. Did they trade off, or sit side by side?',
    reason: 'opening contained both positive and negative affect',
    when: ({ n }) => n.pos_count > 0 && n.neg_count > 0,
  },
  {
    priority: 4, id: 'T_neg',
    question: 'Some difficult feelings came up in that time alone. What did you do with them as they arrived?',
    reason: 'opening contained negative affect',
    when: ({ n }) => n.neg_count > 0 && n.pos_count === 0,
  },
  {
    priority: 4, id: 'T_pos',
    question: 'There was some ease in that time. Was it steady throughout, or did it shift at any point?',
    reason: 'opening contained positive affect',
    when: ({ n }) => n.pos_count > 0 && n.neg_count === 0,
  },

  // ── P6: agency over solitude ───────────────────────────────────────────
  {
    priority: 6, id: 'V_imposed',
    question: 'Was that time alone something you chose, or something that happened to you? Does that distinction change how it felt?',
    reason: 'you marked your solitude as largely imposed rather than chosen',
    when: ({ q }) => q.variety.raw.SV1 <= 2,
  },

  // ── P7: regulation tendency ────────────────────────────────────────────
  {
    priority: 7, id: 'SR_endure',
    question: 'When hard feelings show up in solitude, do you tend to work through them, or wait them out?',
    reason: 'your answers lean toward enduring solitude rather than using it',
    when: ({ q }) => q.selfreg.pct < 0.4,
  },
];

export function selectFollowups(q: Questionnaire, openingText: string): Followup[] {
  const n = analyseNarrative(openingText || '');
  const sig: FollowupSignal = { n, q };
  const cands: Followup[] = FOLLOWUP_TABLE
    .filter((r) => r.when(sig))
    .map(({ priority, id, question, reason }) => ({ priority, id, question, reason }));

  // P5 (dynamic): lowest-scoring capacity probe — not expressible as a static row.
  const caps = Object.keys(q.capacities);
  let lowestCap = caps[0];
  for (const c of caps) {
    if (q.capacities[c] < q.capacities[lowestCap]) lowestCap = c;
  }
  if (q.capacities[lowestCap] <= 5) {
    const [question, reason] = CAP_PROBES[lowestCap];
    cands.push({ priority: 5, id: 'Q_' + lowestCap.slice(0, 3).toUpperCase(), question, reason });
  }

  // Fallback when no rule fires.
  if (cands.length === 0) {
    cands.push({ priority: 99, id: 'general', question: 'What, if anything, surprised you about that time alone?', reason: 'no specific signal triggered; a neutral opener' });
  }

  cands.sort((a, b) => a.priority - b.priority);
  return cands.slice(0, MAX_FOLLOWUPS);
}

// ─────────────────────────────────────────────────────────────────────────
// 5. Cross-validation
// ─────────────────────────────────────────────────────────────────────────
export const DIVERGENCE_THRESHOLD = 0.33;

export interface CrossValidation {
  self_report_positivity: number;
  narrative_positivity: number | null;
  narrative_evidence_strength: string | null;
  result: string | null;
  note: string | null;
}

export function crossValidate(q: Questionnaire, narr: NarrativeAnalysis): CrossValidation {
  const srPos = (q.composite - 10) / 40.0;
  const narPos = narr.affect_positivity;
  const out: CrossValidation = {
    self_report_positivity: pyRound(srPos, 2),
    narrative_positivity: narPos === null ? null : pyRound(narPos, 2),
    narrative_evidence_strength: null,
    result: null,
    note: null,
  };

  if (narr.solitude_density_per100 < 1.0 || narr.affect_total < 2) {
    out.narrative_evidence_strength = 'insufficient';
    out.result = 'indeterminate';
    out.note = 'The narrative is too short or too sparse in solitude/affect language to compare against the questionnaire. Treat the self-report score as standalone for now.';
    return out;
  }

  out.narrative_evidence_strength = 'usable (single sample — illustrative, not robust)';
  const diff = srPos - (narPos as number);
  if (Math.abs(diff) <= DIVERGENCE_THRESHOLD) {
    out.result = 'convergent';
    out.note = 'Your questionnaire score and your own account of recent solitude point in the same direction.';
  } else if (diff > 0) {
    out.result = 'divergence flag (report > narrative)';
    out.note = 'You rate solitude as more stabilising than your recent account of it reads. Your written account of time alone carries more strain than the questionnaire alone would suggest — a tension worth noticing.';
  } else {
    out.result = 'divergence flag (narrative > report)';
    out.note = 'Your written account of recent solitude reads more at-ease than your questionnaire score suggests — your self-rating may be more cautious than your lived account of time alone.';
  }
  return out;
}

// ─────────────────────────────────────────────────────────────────────────
// 6. Bounded interpretive output (schema-templated; connectives only)
// ─────────────────────────────────────────────────────────────────────────
export function boundedSummary(q: Questionnaire, _narr: NarrativeAnalysis, xv: CrossValidation): string {
  const v = q.variety;
  const lines: string[] = [];
  lines.push(
    `On the Solitude Tolerance Index you scored ${q.composite} out of 50, which falls in the “${q.band}” band. ${q.band_desc}`,
  );
  lines.push(
    'Across the five capacities, your scores were: ' +
      Object.entries(q.capacities).map(([cap, sc]) => `${cap} ${sc}/10`).join(', ') + '.',
  );
  lines.push(
    `Your solitude tends to be ${v.orientation}, used mainly in a ${v.dominant_use} way, and your relationship to time alone reflects ${q.selfreg.label}.`,
  );
  if (xv.result === 'indeterminate') {
    lines.push(
      "Your written account of recent solitude was brief, so it isn't used to cross-check the score here. A longer account would let the instrument compare what you report against how you describe time alone in your own words.",
    );
  } else if (xv.result === 'convergent') {
    lines.push(
      'Your own account of a recent time alone is consistent with this score: the way you describe solitude and the feelings around it line up with the questionnaire. ' + xv.note,
    );
  } else {
    lines.push('One thing stands out as worth your attention. ' + xv.note + ' This is an observation to sit with, not a conclusion.');
  }
  lines.push(
    'This is a reflective instrument, not a clinical assessment. High and low scores describe different relationships to solitude, not better or worse ones.',
  );
  return lines.join('\n\n');
}

// ─────────────────────────────────────────────────────────────────────────
// 7. Run
// ─────────────────────────────────────────────────────────────────────────
export interface EngineResult {
  questionnaire: Questionnaire;
  narrative: NarrativeAnalysis;
  cross_validation: CrossValidation;
  followups: Followup[];
  bounded_summary: string;
  engine_version: string;
}

export function run(answers: Answers, narrative: string, opening?: string | null): EngineResult {
  const q = scoreQuestionnaire(answers);
  const followups = selectFollowups(q, opening !== undefined && opening !== null ? opening : narrative);
  const narr = analyseNarrative(narrative || '');
  const xv = crossValidate(q, narr);
  const summary = boundedSummary(q, narr, xv);
  return { questionnaire: q, narrative: narr, cross_validation: xv, followups, bounded_summary: summary, engine_version: ENGINE_VERSION };
}

// ── Cross-instrument context ───────────────────────────────────────────────

export const BIG_FIVE_NOTE =
  'Moderate overlap with Introversion–Extraversion (Big Five). High solitude tolerance tends to co-occur with introversion; low tolerance with extraversion. However, STI measures a distinct construct — the comfort and function of time alone — not simply social preference. Neuroticism also shows modest correlations with low solitude comfort. STI is not a Big Five instrument and adds signal beyond Big Five Extraversion alone.';

export const WS_RELATIONSHIP =
  'STI maps the solitary self — the person\'s relationship with their own company. In the Whole Self model, STI is the foundation: the degree to which a person can be alone with themselves without need for external scaffolding determines how clearly all other self-knowledge can be accessed. A self that cannot tolerate its own company has limited access to the inner life that PRI, PFI, BTI, and CCI describe.';
