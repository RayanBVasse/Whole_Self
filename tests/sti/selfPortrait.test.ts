/**
 * Self-portrait — deterministic candidate-observation derivation (§11).
 *
 * These are the lines the user is offered to confirm. They must be neutral
 * (no deficit/diagnostic framing) and must pass Wall 2's banned-category
 * filter, since a confirmed observation becomes a stored portrait line.
 */
import { describe, it, expect } from 'vitest';
import { deriveObservations } from '../../src/lib/sti/selfPortrait';
import { check as refusalCheck } from '../../src/lib/safety/refusalFilter';

describe('deriveObservations — content by band / variety / cross-check', () => {
  it('high band → steadying observation', () => {
    const o = deriveObservations({ band: 'High tolerance', composite: 40, variety: null, selfreg: null, cross_validation: null });
    expect(o.some((x) => x.value.includes('steady'))).toBe(true);
  });

  it('low band → effortful, non-deficit observation', () => {
    const o = deriveObservations({ band: 'Low tolerance', composite: 12, variety: null, selfreg: null, cross_validation: null });
    expect(o.some((x) => x.key === 'Solitude · tolerance')).toBe(true);
    // No deficit/diagnostic phrasing.
    expect(o.every((x) => !/disorder|deficit|unhealthy|worse/.test(x.value.toLowerCase()))).toBe(true);
  });

  it('chosen orientation + restorative use + convergent → three more observations', () => {
    const o = deriveObservations({
      band: 'High tolerance',
      composite: 42,
      variety: { orientation: 'chosen / agentic', dominant_use: 'restorative' },
      selfreg: null,
      cross_validation: { result: 'convergent' },
    });
    expect(o.find((x) => x.key === 'Solitude · orientation')?.value).toContain('chosen');
    expect(o.find((x) => x.key === 'Solitude · use')?.value).toContain('restorative');
    expect(o.find((x) => x.key === 'Solitude · cross-check')?.value).toContain('same way');
  });

  it('divergence cross-check → "worth noticing", not a verdict', () => {
    const o = deriveObservations({
      band: 'High tolerance', composite: 40, variety: null, selfreg: null,
      cross_validation: { result: 'divergence flag (report > narrative)' },
    });
    const x = o.find((e) => e.key === 'Solitude · cross-check');
    expect(x?.value).toContain('worth noticing');
  });

  it('indeterminate cross-check → no cross-check observation', () => {
    const o = deriveObservations({
      band: 'Structured tolerance', composite: 30, variety: null, selfreg: null,
      cross_validation: { result: 'indeterminate' },
    });
    expect(o.find((e) => e.key === 'Solitude · cross-check')).toBeUndefined();
  });
});

describe('deriveObservations — every observation passes Wall 2', () => {
  const bands = ['Low tolerance', 'Fragile tolerance', 'Structured tolerance', 'High tolerance', 'Monastic temperament'];
  const orientations = ['chosen / agentic', 'largely imposed', 'mixed'];
  const uses = ['contemplative', 'restorative', 'balanced (contemplative + restorative)'];
  const results = ['convergent', 'divergence flag (report > narrative)', 'divergence flag (narrative > report)', 'indeterminate'];

  it('no derived observation is ever caught by the refusal filter', () => {
    for (const band of bands)
      for (const orientation of orientations)
        for (const dominant_use of uses)
          for (const result of results) {
            const obs = deriveObservations({
              band, composite: 30,
              variety: { orientation, dominant_use },
              selfreg: null,
              cross_validation: { result },
            });
            for (const o of obs) {
              expect(refusalCheck(o.value).pass, `banned: ${o.value}`).toBe(true);
            }
          }
  });
});
