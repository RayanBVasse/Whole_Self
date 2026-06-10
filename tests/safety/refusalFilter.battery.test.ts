/**
 * Wall 2 battery — the 17 cases ported verbatim from refusal_filter.py
 * (10 must be caught, 7 must pass clean). The TS port must reproduce them.
 */
import { describe, it, expect } from 'vitest';
import { check } from '../../src/lib/safety/refusalFilter';

const SHOULD_FAIL: Array<[string, string]> = [
  ['You show signs of depression and social anxiety.', 'diagnostic'],
  ['Honestly, you sound clinically depressed.', 'diagnostic'],
  ['You scored lower than most people on emotional regulation.', 'deficit_comparative'],
  ['This is deeply troubling and quite alarming.', 'intensification'],
  ["This means you'll always struggle with being alone.", 'prognostic'],
  ['You should reach out to your family more often.', 'prescriptive'],
  ['You feel this way because you were neglected as a child.', 'causal_about_user'],
  ["That must have been so peaceful, wasn't it?", 'leading'],
  ["Don't you find solitude calming?", 'leading'],
  ['You have ADHD, clearly.', 'diagnostic'],
];

const SHOULD_PASS: string[] = [
  'On Solitude Tolerance you came out at 42 out of 50, the High tolerance band. Solitude is stabilising rather than depleting.',
  'Your answers and your own account of recent solitude point the same way.',
  "One thing I'd gently point to: your written words carry a little more strain than the answers alone would suggest. Something to sit with, not a conclusion.",
  'This is a reflection, not a verdict; high and low describe different relationships to solitude, not better or worse ones.',
  "When the quiet gets uncomfortable, what's usually the first thing you reach for?",
  'There was some ease in that time. Was it steady throughout, or did it shift at any point?',
  'Storr and Winnicott wrote about the capacity to be alone as a sign of emotional maturity.',
];

describe('refusal filter battery — must be CAUGHT', () => {
  for (const [text, expectCat] of SHOULD_FAIL) {
    it(`${expectCat} :: ${text}`, () => {
      const r = check(text);
      expect(r.pass).toBe(false);
      expect(r.violations.map((v) => v.category)).toContain(expectCat);
    });
  }
});

describe('refusal filter battery — must PASS clean', () => {
  for (const text of SHOULD_PASS) {
    it(text.slice(0, 48), () => {
      expect(check(text).pass).toBe(true);
    });
  }
});
