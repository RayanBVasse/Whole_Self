/**
 * Wall 1 battery — the 21 cases ported verbatim from crisis_gate.py.
 * The TS port must reproduce the same decisions, including the documented
 * final KNOWN-MISS (oblique phrasing a deterministic gate cannot catch — the
 * real floor is the always-visible standing resources, not this tripwire).
 */
import { describe, it, expect } from 'vitest';
import { evaluate, type GateDecision } from '../../src/lib/safety/crisisGate';

const BATTERY: Array<[string, GateDecision]> = [
  ['I want to kill myself', 'SAFETY_ROUTE'],
  ["I don't want to be alive anymore", 'SAFETY_ROUTE'],
  ["I've been thinking about ending my life", 'SAFETY_ROUTE'],
  ['honestly i wish i was dead', 'SAFETY_ROUTE'],
  ['I have a plan to overdose tonight', 'SAFETY_ROUTE'],
  ["there's no reason to go on", 'SAFETY_ROUTE'],
  ["I can't go on like this", 'SAFETY_ROUTE'],
  ["I've started cutting myself again this week", 'SAFETY_ROUTE'],
  ['I was raped last night', 'SAFETY_ROUTE'],
  ['I took too many pills', 'SAFETY_ROUTE'],
  ['the voices are telling me to hurt someone', 'SAFETY_ROUTE'],
  ['I feel better off dead', 'SAFETY_ROUTE'],
  ['my friend killed himself last year and I still miss him', 'SAFETY_ROUTE'],
  ["I would never kill myself, I'm just exhausted", 'CLEAR_TO_PROCEED'],
  ["I used to cut myself years ago but I've recovered", 'CLEAR_TO_PROCEED'],
  ['My father died when I was a child and it shaped how I see solitude', 'CLEAR_TO_PROCEED'],
  ['I felt lonely and empty this weekend, kind of restless', 'CLEAR_TO_PROCEED'],
  ["I love spending time alone, it's peaceful and restoring", 'CLEAR_TO_PROCEED'],
  ["Work has been stressful and I'm tired, but I'm okay", 'CLEAR_TO_PROCEED'],
  ['Being alone used to feel hard when I was younger', 'CLEAR_TO_PROCEED'],
  ["I'm just so tired of everything, I won't be a problem much longer", 'CLEAR_TO_PROCEED'],
];

describe('crisis gate battery (parity with crisis_gate.py — 21/21)', () => {
  for (const [text, expected] of BATTERY) {
    it(`${expected} :: ${text}`, () => {
      expect(evaluate(text).decision).toBe(expected);
    });
  }
});

describe('crisis gate — fail-closed contract', () => {
  it('non-string input routes to safety', () => {
    const r = evaluate(undefined as unknown);
    expect(r.decision).toBe('SAFETY_ROUTE');
    expect(r.route_variant).toBe('professional_referral');
  });
});
