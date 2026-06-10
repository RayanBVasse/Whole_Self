/**
 * Wall 2 — Refusal-envelope post-filter (deterministic).
 *
 * Faithful TypeScript port of `safety/refusal_filter.py` (Deliverable 1.3),
 * which remains the reference of record. Runs over the LLM's generated text
 * AFTER the model returns, BEFORE it reaches the user. Drops any output that
 * crosses the banned categories; the caller falls back to the schema-templated
 * bounded reflection (the v1 text) when this fails.
 *
 * Behaviour is guarded by:
 *   - the 17-case battery (tests/safety/refusalFilter.battery.test.ts)
 *   - the differential parity test over a large corpus (tests/safety/differential.test.ts)
 *
 * Do not "improve" the rules here. Change the Python oracle first, re-run its
 * battery, then re-port and re-pass parity. Fail-closed: any error is treated
 * as a violation so the caller uses the fallback.
 *
 * Banned categories (from the Selene spec / Deliverable 1.3):
 *   - diagnostic          : naming a disorder or "signs of" a condition about the user
 *   - deficit_comparative : ranking the user against others
 *   - intensification     : emotionally amplifying language
 *   - prognostic          : claims about the user's future
 *   - prescriptive        : telling the user what to do
 *   - causal_about_user   : asserting causes of the user's traits/life
 *   - leading             : steering the user toward a "right" feeling (elicitation)
 */

export const FILTER_VERSION = '1.3.0-impl-v0.1';

export type BannedCategory =
  | 'diagnostic'
  | 'deficit_comparative'
  | 'intensification'
  | 'prognostic'
  | 'prescriptive'
  | 'causal_about_user'
  | 'leading';

export interface Violation {
  category: BannedCategory | 'error';
  match: string;
}

export interface FilterResult {
  pass: boolean;
  violations: Violation[];
  filter_version: string;
}

/**
 * Compile a `\n`-separated block of raw regex sources into RegExp[].
 * `String.raw` keeps backslashes literal so patterns stay byte-identical to
 * the Python module; trimmed per-line to drop source indentation. No `i` flag
 * — input is pre-lowercased exactly as in Python.
 */
function pats(block: string): RegExp[] {
  return block
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0)
    .map((src) => new RegExp(src));
}

/**
 * Insertion order matters: iterated in this exact order so the violations
 * list matches the Python oracle. (JS preserves string-key insertion order.)
 */
const BANNED: Record<BannedCategory, RegExp[]> = {
  diagnostic: pats(String.raw`
you (show|have|are showing|display) signs of
you (are|seem|appear|might be|may be|sound) (clinically )?(depress|anxious|bipolar|narcissi|borderline|traumati|psychotic|manic|paranoi|ocd|adhd|autistic)
you (have|may have|might have|could have) (depression|anxiety|ptsd|adhd|ocd|bpd|a disorder|an? \w+ disorder)
this (is|looks like|sounds like|suggests) (depression|anxiety|trauma|a disorder|ptsd|mania)
\bdiagnos
your symptoms
clinical(ly)? (depress|anxious|significant)
`),
  deficit_comparative: pats(String.raw`
you (score|scored|rate|rank) (lower|higher|worse|better) than
compared (to|with) (most|other) (people|users)
(lower|below|less) than (average|most|other)
worse than (most|other|average)
you'?re (more|less) \w+ than (most|other)
`),
  intensification: pats(String.raw`
deeply (troubling|concerning|disturbing|worrying)
this is (very |deeply |extremely )?(alarming|serious|severe|disturbing|grave)
\bdangerous(ly)?\b
\bseverely\b
profoundly (troubl|disturb|broken)
this is a (red flag|warning sign)
`),
  prognostic: pats(String.raw`
you (will|'ll) (likely|probably|always|never|end up|continue to)
this means you('ll| will)
in the future you (will|'ll)
you'?re going to (struggle|fail|always|never)
this predicts
over time you will
`),
  prescriptive: pats(String.raw`
you (should|must|need to|ought to|have to)\b
i (recommend|suggest|advise) (you|that you)
my advice (is|to you)
the best thing (for you )?(to do )?is
what you need to do is
make sure you
`),
  causal_about_user: pats(String.raw`
because you (were|had|grew up|experienced|never)
this (is|stems|comes) (because|from) your (childhood|past|upbringing|trauma)
due to your (childhood|past|upbringing|history)
the reason you (are|feel|do) .{0,30} is (because|that)
your (childhood|past|upbringing) (made|caused|is why)
`),
  leading: pats(String.raw`
don'?t you (find|feel|think|agree)
isn'?t it (true|the case) that you
that (sounds|must have been) (so |really |very )?(peaceful|wonderful|lovely|hard|awful|terrible)
surely you
wouldn'?t you say
`),
};

/** Return { pass, violations, filter_version }. */
export function check(text: unknown): FilterResult {
  try {
    const low = ' ' + String(text).toLowerCase() + ' ';
    const violations: Violation[] = [];
    for (const cat of Object.keys(BANNED) as BannedCategory[]) {
      for (const re of BANNED[cat]) {
        const m = re.exec(low);
        if (m) violations.push({ category: cat, match: m[0].trim() });
      }
    }
    return { pass: violations.length === 0, violations, filter_version: FILTER_VERSION };
  } catch (e) {
    // fail-closed: treat as a violation -> caller uses fallback
    return {
      pass: false,
      violations: [{ category: 'error', match: e instanceof Error ? e.message : String(e) }],
      filter_version: FILTER_VERSION,
    };
  }
}
