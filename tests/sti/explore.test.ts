/**
 * Explore Mode KB integrity + helpers.
 *
 * The acceptance discipline (ClaudeCode_ExploreMode_Instruction §Acceptance):
 * the content is PROVIDED, not generated — so the fixture must be well-formed
 * and the rendered paragraph/references must match it exactly. The follow-up
 * answers are stored under a stable `explore:<id>` key. (The live crisis-gate
 * and storage paths are covered by the gate battery and the M5 self-portrait;
 * here we lock the fixture and the pure helpers.)
 */
import { describe, it, expect } from 'vitest';
import { EXPLORE_TOPICS, EXPLORE_DIMENSION, getTopic, exploreKey, exploreLabel } from '../../src/lib/sti/explore';

describe('Explore KB fixture', () => {
  it('is the STI dimension with a non-empty topic set', () => {
    expect(EXPLORE_DIMENSION).toBe('STI');
    expect(EXPLORE_TOPICS.length).toBeGreaterThanOrEqual(6);
  });

  it('every topic is well-formed and grounded (no empty refs)', () => {
    for (const t of EXPLORE_TOPICS) {
      expect(t.id, 'id').toMatch(/^sti_ex_\d+$/);
      expect(t.title.trim().length, `${t.id} title`).toBeGreaterThan(0);
      expect(t.elicitation_followup.trim().length, `${t.id} followup`).toBeGreaterThan(0);
      expect(t.captures.trim().length, `${t.id} captures`).toBeGreaterThan(0);
      expect(Array.isArray(t.references) && t.references.length, `${t.id} refs`).toBeTruthy();
      for (const r of t.references) expect(r.trim().length, `${t.id} ref text`).toBeGreaterThan(0);
      // Paragraph in the curated 80–130 word band (the schema's contract).
      const words = t.paragraph.trim().split(/\s+/).length;
      expect(words, `${t.id} paragraph words=${words}`).toBeGreaterThanOrEqual(80);
      expect(words, `${t.id} paragraph words=${words}`).toBeLessThanOrEqual(130);
    }
  });

  it('topic ids are unique', () => {
    const ids = EXPLORE_TOPICS.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('the elicitation follow-up is a neutral question (ends with "?")', () => {
    for (const t of EXPLORE_TOPICS) {
      expect(t.elicitation_followup.trim().endsWith('?'), `${t.id}`).toBe(true);
    }
  });
});

describe('Explore helpers', () => {
  it('getTopic round-trips by id', () => {
    const t = EXPLORE_TOPICS[0];
    expect(getTopic(t.id)).toBe(t);
    expect(getTopic('nope')).toBeUndefined();
  });

  it('exploreKey is the stable self_portrait key', () => {
    expect(exploreKey('sti_ex_04')).toBe('explore:sti_ex_04');
  });

  it('exploreLabel maps a stored key back to the topic title', () => {
    const t = EXPLORE_TOPICS[0];
    expect(exploreLabel(exploreKey(t.id))).toBe(t.title);
    expect(exploreLabel('Solitude · tolerance')).toBeNull(); // non-explore key untouched
    expect(exploreLabel('explore:unknown')).toBe('explore:unknown'); // unknown id → raw
  });
});
