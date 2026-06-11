/**
 * STI engine — readable sanity checks on the three demo profiles from
 * sti_engine.py (convergent / divergent / low). The exhaustive parity lives in
 * differential.test.ts; these make the expected behaviour legible.
 */
import { describe, it, expect } from 'vitest';
import { run, scoreQuestionnaire, type Answers } from '../../src/lib/sti/engine';

const core = (k: number): Answers => ({
  PWS1: k, PWS2: k, ESR1: k, ESR2: k, AOI1: k, AOI2: k, BS1: k, BS2: k, EC1: k, EC2: k,
});
// Full 19-item set (the engine scores variety + self-reg too, so all are required).
const full = (k: number): Answers => ({
  ...core(k), SV1: k, SV2: k, SV3: k, SV4: k, SV5: k, SR1: k, SR2: k, SR3: k, SR4: k,
});

const convergent: Answers = { ...core(5), SV1: 5, SV2: 5, SV3: 4, SV4: 5, SV5: 1, SR1: 5, SR2: 5, SR3: 4, SR4: 1 };
const divergent: Answers = { ...core(5), SV1: 4, SV2: 4, SV3: 4, SV4: 4, SV5: 2, SR1: 5, SR2: 4, SR3: 4, SR4: 2 };
const low: Answers = { ...core(2), SV1: 2, SV2: 2, SV3: 2, SV4: 2, SV5: 4, SR1: 2, SR2: 2, SR3: 2, SR4: 4 };

const N_CONVERGENT = 'Last weekend I spent two whole days alone in the house. I love the quiet. I sat with my own thoughts, did some reading, and felt calm and restored. The stillness was peaceful and I came out of it feeling clear and grounded, completely at ease on my own.';
const N_DIVERGENT = 'I was alone all weekend. The quiet got to me after a while. I felt restless and a bit lonely, kind of empty by the end. The silence felt hollow and I was on edge, anxious, missing people more than I expected.';
const N_LOW = 'It was fine I guess. Nothing much happened.';

describe('STI scoring — bands', () => {
  it('all-5 core scores 50 → Monastic temperament', () => {
    const q = scoreQuestionnaire(full(5));
    expect(q.composite).toBe(50);
    expect(q.band).toBe('Monastic temperament');
  });
  it('all-2 core scores 20 → Fragile tolerance', () => {
    const q = scoreQuestionnaire(full(2));
    expect(q.composite).toBe(20);
    expect(q.band).toBe('Fragile tolerance');
  });
  it('reverse-keyed items invert (SV5/SR4)', () => {
    // SV5=1 (reverse) contributes 5; SR4=1 (reverse) contributes 5.
    const q = scoreQuestionnaire(convergent);
    expect(q.variety.raw.SV5).toBe(5);
    expect(q.selfreg.score).toBe(5 + 5 + 4 + 5); // SR1..SR4 with SR4 reversed
  });
});

describe('STI cross-validation — demo profiles', () => {
  it('convergent: high score + positive narrative → convergent', () => {
    expect(run(convergent, N_CONVERGENT).cross_validation.result).toBe('convergent');
  });
  it('divergent: high score + strained narrative → divergence flag (report > narrative)', () => {
    expect(run(divergent, N_DIVERGENT).cross_validation.result).toBe('divergence flag (report > narrative)');
  });
  it('low: short narrative → indeterminate', () => {
    expect(run(low, N_LOW).cross_validation.result).toBe('indeterminate');
  });
});

describe('STI fail-closed inputs', () => {
  it('missing answer throws', () => {
    const bad = { ...full(5) } as Answers;
    delete bad.SV1;
    expect(() => scoreQuestionnaire(bad)).toThrow(/Missing answer/);
  });
  it('out-of-range throws', () => {
    expect(() => scoreQuestionnaire({ ...convergent, PWS1: 9 })).toThrow(/out of range/);
  });
});
