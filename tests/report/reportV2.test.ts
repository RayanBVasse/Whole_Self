/**
 * Report v2 regression — deterministic brief + phrasing pipeline.
 *
 * Locks in the behaviour verified against the Marcel exemplar
 * (Marcel_WholeSelf_FULL_Report_v2_ENRICHED.md): per-lens quote routing,
 * meta-question filtering, the three within-module tensions, the cited
 * co-occurrence line, and the phrasing pipeline's parse / Wall-2 guards.
 * Uses a stubbed LlmClient so no network or API key is needed.
 */
import { describe, it, expect } from 'vitest';
import { buildReportBrief, generateReportV2 } from '../../src/lib/report/reportV2';
import type { FindingsPacket, MiniReflection, Quote } from '../../src/lib/report/packetBuilder';
import type { LlmClient } from '../../src/lib/sti/selene';

const mr = (
  band: string,
  quotes: Quote[],
  tension: MiniReflection['within_module_tension'],
): MiniReflection => ({ band, mini_summary: `${band || 'x'} summary`, tagged_quotes: quotes, within_module_tension: tension });

const soloQ: Quote = { text: "does an extended period of being in solitude have any negative impact on a person's life or mental capacity?", module: 'STI', facet: 'solitude', kind: 'meta_question' };
const misfitQ: Quote = { text: "a misfit — not in a community that accepted me as one of them, but with others, an outsider who could be dismissed any time.", module: 'STI', facet: 'belonging', kind: 'reflective' };
const resilQ: Quote = { text: "many low points — being fired, an abusive partner who would not leave, a discriminatory environment at work and in life. I think I was just very resilient. There was no other option but to keep going.", module: 'PRI', facet: 'narrative_identity', kind: 'reflective' };
const extraQ: Quote = { text: "new jobs, new hope, new people, and the cycle repeated. I just had bad luck, and I was a misfit.", module: 'BTI', facet: 'belonging', kind: 'reflective' };

function marcelPacket(): FindingsPacket {
  return {
    user_id: 'marcel', generated_at: '2026-07-06T00:00:00.000Z', engine_version: 'test',
    modules: {
      sti: { composite: 46, band: 'monastic_temperament', quotes: [soloQ] },
      pri: { richness: 0.76, curiosity: 0.79, reflection: 0.77, narrative_identity: 0.43, composite: 0.77, richness_band: 'high', curiosity_band: 'high', reflection_band: 'high', narrative_band: 'moderate', reflection_subdims: { self_reflection: 0.77, insight: 0.6 }, quotes: [resilQ] },
      pfi: { facets: { cross_context_consistency: 1.0, felt_alignment: 0.25, self_monitoring: 0.25, audience_awareness: 0.25, presentation_effort: 0.25 }, quotes: [] },
      cci: { gate: 'yes', section1: { independent: 0.71, interdependent: 0.38, harmony_face: 0.42, vertical_orientation: 0.42 }, section2: { frame_switching: 0.75, belonging: 0.63, host_engagement: 0.56, bicultural_integration: 0.45, heritage_maintenance: 0.19 }, quotes: [] },
      bti: { dimension_ratios: { category: 0, relational: 0.5, exchange: 0.25, autonomous: 1.0 }, dominant_motif: 'Autonomous', dominant_ratio: 1.0, quotes: [misfitQ, extraQ] },
    },
    mini_reflections: {
      sti: mr('monastic_temperament', [soloQ], { pattern: 'x', question: 'How much of your ease alone is chosen, and how much was forged by not being let in?', synthesis_clause: 'your solitude reads as autonomy rather than aversion' }),
      pri: mr('', [resilQ], null),
      pfi: mr('', [], { pattern: 'x', question: 'Where does the steady, un-performing version of you cost you something?', synthesis_clause: 'your consistency lives alongside rarely feeling fully yourself' }),
      cci: mr('', [], null),
      bti: mr('Autonomous', [misfitQ, extraQ], { pattern: 'x', question: 'Is autonomy here a stance you value — or the belonging you built when the other kinds were not safe?', synthesis_clause: 'your independence was as much forged as chosen' }),
    },
    wall3: { self_reflection: 0.77, insight: 0.6, fired: false },
    cross_checks: [],
    all_quotes: [soloQ, misfitQ, resilQ, extraQ],
  };
}

const lens = (b: ReturnType<typeof buildReportBrief>, k: string) => b.lenses.find((l) => l.key === k)!;

describe('buildReportBrief (Marcel exemplar shape)', () => {
  const brief = buildReportBrief(marcelPacket());

  it('solitude: the sole quote is a question — no reflective, meta_question + tension surface', () => {
    const l = lens(brief, 'solitude');
    expect(l.reflective_quote).toBeNull();
    expect(l.meta_question).toContain('negative impact');
    expect(l.tension_question).toContain('forged by not being let in');
    expect(l.reading).toContain('46/50');
  });

  it('belonging: routed "misfit/outsider" quote lands here, tension set', () => {
    const l = lens(brief, 'belonging');
    expect(l.reflective_quote).toContain('misfit');
    expect(l.tension_question).toContain('autonomy');
  });

  it('inner_life: resilience quote is chosen; persona tension fires', () => {
    expect(lens(brief, 'inner_life').reflective_quote).toContain('resilient');
    expect(lens(brief, 'persona').tension_question).toContain('cost you something');
  });

  it('carries three tensions and the cited autonomy<->solitude co-occurrence', () => {
    expect(brief.cross_check.tension_questions).toHaveLength(3);
    expect(brief.synthesis.co_occurrence).toContain('autonomy-preserving belonging');
    expect(brief.synthesis.co_occurrence).toContain('Nguyen');
  });

  it('does not reuse a lens quote as the synthesis anchor (de-dup)', () => {
    const used = new Set(brief.lenses.map((l) => l.reflective_quote).filter(Boolean));
    expect(used.has(brief.synthesis.anchor_quote)).toBe(false);
  });

  it('every lens carries its fixed Big Five bridge line', () => {
    expect(lens(brief, 'solitude').big_five_adjacency).toContain('autonomy, not introversion');
    expect(lens(brief, 'inner_life').big_five_adjacency).toContain('Openness');
    expect(lens(brief, 'persona').big_five_adjacency).toContain('no single dial names this');
    expect(lens(brief, 'belonging').big_five_adjacency).toContain('agreeableness/extraversion');
    expect(lens(brief, 'culture').big_five_adjacency).toContain('willingness to move across cultural frames');
  });
});

describe('Big Five woven through the report (BigFive-Woven handoff)', () => {
  it('renders "In Big Five terms:" per lens, before "What it doesn\'t mean", no standalone table', async () => {
    const res = await generateReportV2(marcelPacket(), undefined, stub(validJson));
    const html = res.html;
    expect(html).not.toContain('How each lens relates to the Big Five'); // standalone table retired
    expect((html.match(/In Big Five terms:/g) ?? []).length).toBe(5); // one per lens
    const bigFiveIdx = html.indexOf('In Big Five terms:');
    const doesntMeanIdx = html.indexOf("What it doesn't mean:");
    expect(bigFiveIdx).toBeGreaterThan(-1);
    expect(bigFiveIdx).toBeLessThan(doesntMeanIdx);
  });

  it('Layers section carries the forward-pointer', async () => {
    const res = await generateReportV2(marcelPacket(), undefined, stub(validJson));
    expect(res.html).toContain('where it sits on the Big Five');
  });

  it('synthesis tie: all 3 traits + all 3 tensions fire (Marcel triggers everything)', async () => {
    const res = await generateReportV2(marcelPacket(), undefined, stub(validJson));
    expect(res.fallbacks).not.toContain('big_five_tie');
    expect(res.html).toContain('And in the terms you already know:');
    expect(res.html).toContain('introverted, high in openness, and low on the need to affiliate');
    expect(res.html).toContain('that your solitude reads as autonomy rather than aversion');
    expect(res.html).toContain('that your consistency lives alongside rarely feeling fully yourself');
    expect(res.html).toContain('that your independence was as much forged as chosen');
  });

  it('synthesis tie falls back gracefully when no traits/tensions fire', async () => {
    const p = marcelPacket();
    p.modules.sti.composite = 10; // low — no "introverted"
    p.modules.pri.curiosity = 0.2; p.modules.pri.richness = 0.2; // no "openness"
    p.modules.bti.dimension_ratios.autonomous = 0.1; // no "low need to affiliate"
    p.mini_reflections.sti.within_module_tension = null;
    p.mini_reflections.pfi.within_module_tension = null;
    p.mini_reflections.bti.within_module_tension = null;
    const res = await generateReportV2(p, undefined, stub(validJson));
    expect(res.html).toContain('somewhere in the moderate middle');
    expect(res.html).toContain('the way these five readings sit together');
  });
});

// ── Stub LLM clients ──────────────────────────────────────────────────────────

const validJson = JSON.stringify({
  lenses: {
    solitude: 'Your solitude reads as a settled capacity to be alone.',
    inner_life: 'A curious, inwardly rich reading, with a story still being written.',
    persona: 'You stay the same across rooms while rarely feeling fully yourself.',
    belonging: 'You belong on your own terms.',
    culture: 'You move into new cultural frames with fluency.',
  },
  cross_check: 'Your readings mostly point the same way; two honest tensions are worth carrying.',
  synthesis: 'A resilient person who belongs on their own terms.',
});

const stub = (text: string): LlmClient => ({ complete: async () => text });

describe('generateReportV2 pipeline (per-block fallback, A2a)', () => {
  it('happy path: all blocks phrased, nothing falls back', async () => {
    const res = await generateReportV2(marcelPacket(), 'test_ar@example.com', stub(validJson));
    expect(res.fallbacks).toEqual([]);
    const html = res.html;
    expect(html).toContain('The layers of a person');
    expect(html.toLowerCase()).toContain('did not measure your big five');
    expect(html).toContain('Stylistic Drift Detection Pipeline');
    expect(html).toContain('misfit'); // routed reflective quote rendered
    expect(html).toContain('negative impact'); // meta_question surfaced
    expect(html).not.toMatch(/\borganic\b/i); // BTI rename honoured
  });

  it('llm disabled (null): every block templates, report still ships', async () => {
    const res = await generateReportV2(marcelPacket(), undefined, null);
    expect(res.fallbacks.length).toBe(7);
    expect(res.html).toContain('From your Solitude reflection'); // deterministic template
    expect(res.html).toContain('Stylistic Drift Detection Pipeline'); // fixed sections intact
    expect(res.html).toContain('misfit'); // quotes still deterministic
  });

  it('non-JSON model output: retries, then templates all blocks', async () => {
    const res = await generateReportV2(marcelPacket(), undefined, stub('Sorry, prose not JSON.'));
    expect(res.fallbacks.length).toBe(7);
    expect(res.html).toContain('From your Solitude reflection');
  });
});

describe('Wall-2 on report prose (A1): blocked block -> template, others kept', () => {
  const banned: Record<string, string> = {
    'deficit-comparative': 'You score higher than most people on this trait.',
    diagnostic: 'You have depression and should see a therapist.',
    prognostic: 'You will likely struggle with relationships in the future.',
  };

  for (const [label, phrase] of Object.entries(banned)) {
    it(`${label} in one block -> that block templated, phrase never shown`, async () => {
      const bad = JSON.parse(validJson);
      bad.synthesis = phrase; // push the banned category through the synthesis block
      const res = await generateReportV2(marcelPacket(), undefined, stub(JSON.stringify(bad)));
      expect(res.fallbacks).toContain('synthesis');
      expect(res.fallbacks).not.toContain('solitude'); // clean blocks preserved
      expect(res.html).not.toContain(phrase); // blocked text never reaches the page
      expect(res.html).toContain('Your solitude reads as a settled capacity'); // clean LLM block kept
      expect(res.html).toContain('Across five lenses'); // deterministic synthesis template used
    });
  }
});

describe('Wall-1 on quotes (A2b): crisis-flagged spans are never surfaced', () => {
  const CRISIS = 'I have been thinking about ending my life lately, honestly.';

  it('drops a crisis-flagged reflective quote; that lens renders with no quote', () => {
    const p = marcelPacket();
    // Replace belonging's tagged quotes with only a crisis-flagged one.
    const crisisQ: Quote = { text: CRISIS, module: 'BTI', facet: 'belonging', kind: 'reflective' };
    p.mini_reflections.bti.tagged_quotes = [crisisQ];
    p.all_quotes = [crisisQ];
    const b = buildReportBrief(p);
    expect(lens(b, 'belonging').reflective_quote).toBeNull();
    expect(b.synthesis.anchor_quote).toBeNull(); // not eligible as anchor either
  });

  it('crisis text never appears in the rendered report', async () => {
    const p = marcelPacket();
    p.mini_reflections.pri.tagged_quotes = [{ text: CRISIS, module: 'PRI', facet: 'narrative_identity', kind: 'reflective' }];
    p.all_quotes = [{ text: CRISIS, module: 'PRI', facet: 'narrative_identity', kind: 'reflective' }];
    const res = await generateReportV2(p, undefined, null);
    expect(res.html).not.toContain('ending my life');
  });
});
