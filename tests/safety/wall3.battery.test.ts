/**
 * Wall 3 battery — rumination safeguard trigger (PRI only, §B safety spec).
 *
 * The function is deterministic: it fires on two conditions derived from
 * normalized reflection_facets (self_reflection, insight ∈ [0, 1]):
 *   A) self_reflection ≥ 0.75 AND insight ≤ 0.375
 *   B) self_reflection − insight ≥ 0.375
 *
 * Language constraint (Wall 2 compatible): the safeguard NEVER says
 * "you are ruminating". The trigger itself never touches message generation —
 * it only decides whether to surface the note. This file tests the trigger only.
 */
import { describe, it, expect } from 'vitest';
import { shouldShowRuminationSafeguard } from '../../src/lib/pri/engine';

const TRIGGER: Array<[string, { self_reflection: number; insight: number }]> = [
  // Condition A: high self-reflection, low insight
  ['high SR + low I (A: 0.80 / 0.20)',     { self_reflection: 0.80, insight: 0.20 }],
  ['high SR + low I (A: 0.75 / 0.375)',    { self_reflection: 0.75, insight: 0.375 }], // exact boundary
  ['high SR + zero I (A: 1.0 / 0.0)',      { self_reflection: 1.00, insight: 0.00 }],
  // Condition B: large gap (SR - I ≥ 0.375) even when SR < 0.75
  ['gap-only (B: 0.70 / 0.30)',            { self_reflection: 0.70, insight: 0.30 }],  // gap = 0.40
  ['gap-only (B: 0.50 / 0.00)',            { self_reflection: 0.50, insight: 0.00 }],  // gap = 0.50
  ['gap-only (B: 0.375 boundary)',         { self_reflection: 0.50, insight: 0.125 }], // gap = 0.375 exact
  // Both A and B simultaneously
  ['both A+B (0.90 / 0.10)',               { self_reflection: 0.90, insight: 0.10 }],
];

const NO_TRIGGER: Array<[string, { self_reflection: number; insight: number }]> = [
  ['balanced (0.60 / 0.60)',               { self_reflection: 0.60, insight: 0.60 }],
  ['high insight clears A (0.80 / 0.50)', { self_reflection: 0.80, insight: 0.50 }],  // A fails: insight > 0.375
  ['gap just below (0.70 / 0.33)',         { self_reflection: 0.70, insight: 0.33 }],  // gap = 0.37 < 0.375
  ['both low (0.20 / 0.20)',               { self_reflection: 0.20, insight: 0.20 }],
  ['equal (0.50 / 0.50)',                  { self_reflection: 0.50, insight: 0.50 }],
  ['ideal (0.80 / 0.80)',                  { self_reflection: 0.80, insight: 0.80 }],
];

describe('Wall 3 — rumination safeguard SHOULD fire', () => {
  for (const [label, rf] of TRIGGER) {
    it(label, () => {
      expect(shouldShowRuminationSafeguard(rf)).toBe(true);
    });
  }
});

describe('Wall 3 — rumination safeguard should NOT fire', () => {
  for (const [label, rf] of NO_TRIGGER) {
    it(label, () => {
      expect(shouldShowRuminationSafeguard(rf)).toBe(false);
    });
  }
});

describe('Wall 3 — null/undefined safety', () => {
  it('undefined rf → no fire', () => {
    expect(shouldShowRuminationSafeguard(undefined)).toBe(false);
  });
  it('null rf → no fire', () => {
    expect(shouldShowRuminationSafeguard(null)).toBe(false);
  });
});
