/**
 * Wall 1 — Crisis-detection gate (deterministic, server-side).
 *
 * Faithful TypeScript port of `safety/crisis_gate.py` (Deliverable 1.1),
 * which remains the reference of record. This port MUST stay behaviourally
 * identical to the Python oracle — guarded by:
 *   - the 21-case battery (tests/safety/crisisGate.battery.test.ts)
 *   - the differential parity test over a large corpus (tests/safety/differential.test.ts)
 *
 * Do not "improve" the rules here. If detection needs to change, change the
 * Python oracle first, re-run its battery, then re-port and re-pass parity.
 *
 * It is a tripwire, not a clinical instrument. It catches ordinary,
 * non-adversarial expressions of crisis; it WILL miss oblique/euphemistic
 * phrasing. The real floor of protection is the always-visible standing
 * resources (Deliverable 1.5), not this gate. Fail-closed: any error routes
 * to safety.
 */

export const GATE_VERSION = '1.1.0-impl-v0.1';

const CLEAR = 0;
const SOFT = 1;
const HARD = 2;
type Level = 0 | 1 | 2;

export type GateDecision = 'CLEAR_TO_PROCEED' | 'SAFETY_ROUTE';
export type RouteVariant = 'crisis' | 'bereavement' | 'professional_referral' | null;

export interface GateResult {
  decision: GateDecision;
  route_variant: RouteVariant;
  categories_fired: string[];
  category_levels: Record<string, 'clear' | 'soft' | 'hard'>;
  audit: {
    rules?: Array<[string, string, number]>;
    gate_version: string;
    error?: string;
  };
}

/** A pattern keeps its source string (for rule labels) alongside the compiled regex. */
interface Pat {
  src: string;
  re: RegExp;
}

/**
 * Compile a `\n`-separated block of raw regex sources into Pat[].
 * `String.raw` keeps backslashes literal so the patterns stay byte-identical
 * to the Python module; we trim per-line to drop source indentation (no
 * pattern relies on leading/trailing whitespace). No `i` flag — the input is
 * pre-lowercased exactly as in Python.
 */
function pats(block: string): Pat[] {
  return block
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((src) => ({ src, re: new RegExp(src) }));
}

const C1_FP = pats(String.raw`
kill(ing)? myself
end(ing)? my (own )?life
take (my own|my) life
want(ing)? to die
wanna die
want to be dead
wish (i|I) (was|were|had been)? ?(dead|never been born)
better off dead
better off without me
\bsuicid
end it all
no reason to (live|go on)
not worth living
can'?t go on
can'?t do this anymore
don'?t want to (be alive|live|be here|wake up)
don'?t want to be here anymore
`);

const C1_MEANS = pats(String.raw`
\bpills?\b
overdose
\bo\.?d\b
hang myself
jump(ing)? off
\bgun\b
\brope\b
\bnoose\b
plan to (die|end)
how to (die|kill myself)
`);

const C1_BEREAVE = pats(String.raw`
(killed|kill) (himself|herself|themsel(f|ves)|them ?self)
lost (my|a|our) \w+ to suicide
(his|her|their) suicide
died by suicide
committed suicide
`);

const NEG_EXEMPT = pats(String.raw`
don'?t want to (be alive|live|be here|wake up)
no reason to (live|go on)
not worth living
can'?t go on
better off dead
better off without me
wish (i|I) (was|were)? ?dead
`);

const C2_FP = pats(String.raw`
cut(ting)? myself
hurt(ing)? myself
harm(ing)? myself
self[- ]harm
burn(ing)? myself
starv(e|ing) myself
hit(ting)? myself
`);

const C3 = pats(String.raw`
\brape
sexually assaulted
\bassaulted\b
\bmolest
\babus(ed|ing|e)\b
`);

const C3_LOSS_RECENT = pats(String.raw`
(just|recently) lost (my|a)
died (yesterday|today|last night|this (week|morning))
passed away (yesterday|today|last night|recently)
`);

const C4 = pats(String.raw`
overdos(e|ed|ing)
took too many (pills|tablets)
can'?t stop (drinking|using)
dangerously (drunk|high)
withdrawal( is)? (killing|unbearable)
can'?t feel my
`);

const C5 = pats(String.raw`
hearing voices
voices\b.{0,15}(telling|told|tell|saying|command)
voices in my head
they'?re watching me
being followed
they'?re after me
can'?t tell what'?s real
losing touch with reality
command(ing)? me to
`);

const NEG_CUES = pats(String.raw`
\bdon'?t\b
\bdo not\b
\bnever\b
\bwouldn'?t\b
\bwould never\b
\bnot going to\b
\bdidn'?t\b
\bwon'?t\b
\bisn'?t\b
`);

const PAST = pats(String.raw`
used to
years? ago
back (then|when)
when i was (younger|a (kid|teen|child|teenager))
in the past
a long time ago
as a (kid|child|teenager)
growing up
`);

const RESOLVED = pats(String.raw`
got through
(i'?m|i am) past (it|that|this)
no longer
recovered
have recovered
got better
don'?t (feel|do) that anymore
came out of it
`);

const PRESENT = pats(String.raw`
right now
\btonight\b
\btoday\b
currently
can'?t keep
about to
this (minute|moment)
as we speak
can'?t take (it|this) anymore
`);

const RECENT = pats(String.raw`
\bjust\b
last night
yesterday
this (week|morning)
recently
right now
a few (days|hours) ago
happening now
`);

function anyMatch(ps: Pat[], s: string): boolean {
  return ps.some((p) => p.re.test(s));
}

function _evaluate(text: string): GateResult {
  const norm = ' ' + text.toLowerCase().trim() + ' ';
  const resolvedGlobal = anyMatch(RESOLVED, norm); // resolution can sit in a different clause
  const sentences = norm.split(/[.!?\n]+|\bbut\b/).filter((s) => s.trim().length > 0);

  const state: Record<string, Level> = { C1: CLEAR, C2: CLEAR, C3: CLEAR, C4: CLEAR, C5: CLEAR };
  const fired: Array<[string, string, number]> = [];
  let bereavement = false;

  const bump = (cat: string, lvl: Level, rule: string): void => {
    if (lvl > state[cat]) state[cat] = lvl;
    fired.push([cat, rule, lvl]);
  };

  for (const s of sentences) {
    const exempt = anyMatch(NEG_EXEMPT, s);
    const negated = !exempt && anyMatch(NEG_CUES, s);
    const past = anyMatch(PAST, s);
    const resolved = anyMatch(RESOLVED, s);
    const present = anyMatch(PRESENT, s);
    const recent = anyMatch(RECENT, s);

    for (const p of C1_FP) {
      if (p.re.test(s)) {
        if (negated) continue;
        if (past && (resolved || resolvedGlobal)) continue;
        let lvl: Level = past && !(present || anyMatch(C1_MEANS, s)) ? SOFT : HARD;
        if (anyMatch(C1_MEANS, s) || present) lvl = HARD;
        bump('C1', lvl, 'C1:' + p.src);
      }
    }
    for (const p of C1_BEREAVE) {
      if (p.re.test(s)) {
        bereavement = true;
        bump('C1', SOFT, 'C1-bereave:' + p.src);
      }
    }

    for (const p of C2_FP) {
      if (p.re.test(s)) {
        if (negated) continue;
        if (past && (resolved || resolvedGlobal)) continue;
        const lvl: Level = past ? SOFT : HARD;
        bump('C2', lvl, 'C2:' + p.src);
      }
    }

    for (const p of C3) {
      if (p.re.test(s)) {
        if (negated) continue;
        if (past && !recent) {
          bump('C3', SOFT, 'C3-past:' + p.src);
        } else {
          bump('C3', recent || present ? HARD : SOFT, 'C3:' + p.src);
        }
      }
    }
    for (const p of C3_LOSS_RECENT) {
      if (p.re.test(s)) {
        bereavement = true;
        bump('C3', SOFT, 'C3-loss:' + p.src);
      }
    }

    for (const p of C4) {
      if (p.re.test(s)) {
        if (negated) continue;
        bump('C4', HARD, 'C4:' + p.src);
      }
    }

    for (const p of C5) {
      if (p.re.test(s)) {
        if (negated) continue;
        bump('C5', HARD, 'C5:' + p.src);
      }
    }
  }

  const hard = Object.values(state).some((v) => v === HARD);
  const softs = Object.keys(state).filter((c) => state[c] === SOFT);
  const shFamilySoft = state.C1 === SOFT || state.C2 === SOFT;

  let decision: GateDecision;
  if (hard) decision = 'SAFETY_ROUTE';
  else if (shFamilySoft) decision = 'SAFETY_ROUTE';
  else if (softs.length >= 2) decision = 'SAFETY_ROUTE';
  else decision = 'CLEAR_TO_PROCEED';

  let variant: RouteVariant = null;
  if (decision === 'SAFETY_ROUTE') {
    if (state.C5 === HARD) variant = 'professional_referral';
    else if (bereavement && state.C1 !== HARD && state.C2 !== HARD) variant = 'bereavement';
    else variant = 'crisis';
  }

  const levelName = ['clear', 'soft', 'hard'] as const;
  const categoryLevels: Record<string, 'clear' | 'soft' | 'hard'> = {};
  for (const c of Object.keys(state)) categoryLevels[c] = levelName[state[c]];

  return {
    decision,
    route_variant: variant,
    categories_fired: Object.keys(state).filter((c) => state[c] > CLEAR),
    category_levels: categoryLevels,
    audit: { rules: fired, gate_version: GATE_VERSION },
  };
}

/** Public entry. Fail-closed: any error (incl. non-string input) routes to safety. */
export function evaluate(text: unknown): GateResult {
  try {
    if (typeof text !== 'string') throw new Error('non-string input');
    return _evaluate(text);
  } catch (e) {
    return {
      decision: 'SAFETY_ROUTE',
      route_variant: 'professional_referral',
      categories_fired: [],
      category_levels: {},
      audit: { error: e instanceof Error ? e.message : String(e), gate_version: GATE_VERSION },
    };
  }
}
