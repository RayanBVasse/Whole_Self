/**
 * PRI (Inner Life) scoring engine — deterministic, no LLM.
 *
 * Item bank loaded from pri_items.json (76 original statements across 5 sections).
 * All items are original wording inspired by the cited constructs — not verbatim
 * PRLQ / 5DC / SRIS / narrative-coding scheme items. See json for provenance.
 *
 * Five sections — four in the composite, narrative identity reserved for synthesis layer:
 *   Section 1 · Psychological Richness    18 items  PRI-R-*
 *   Section 2 · Curiosity                 20 items  PRI-C-*  (5 facets)
 *   Section 3 · Self-Reflection & Insight 16 items  PRI-S-*  (2 facets)
 *   Section 4 · Narrative Identity        17 items  PRI-N-*  (6 facets)  [synthesis layer]
 *   Section 5 · Emotional Granularity      5 items  PRI-EG-* (self-report anchor; Channel-2 primary)
 *
 * Reverse scoring: items with reverse:true scored as (6 - raw_value).
 * Bands are exploratory — no published norms backing these thresholds.
 */

import rawBank from './pri_items.json';

// ── JSON types ──────────────────────────────────────────────────────────────

interface RawItem {
  id: string;
  facet: string;
  reverse: boolean;
  text: string;
}

interface RawProvenance {
  construct: string;
  source: string;
  status: string;
  wording: string;
  claim_boundary: string;
}

interface RawSection {
  id: string;
  order: number;
  title: string;
  intro: string;
  provenance: RawProvenance;
  curious?: string;
  measurement_note?: string;
  items: RawItem[];
}

interface RawBank {
  module: string;
  module_title: string;
  version: string;
  scale: { min: number; max: number; labels: Record<string, string> };
  item_count: number;
  wording_status: string;
  global_claim_boundary: string;
  disclaimer: string;
  intro: string;
  sections: RawSection[];
}

// ── Exported item type ──────────────────────────────────────────────────────

export interface PriItem {
  id: string;
  /** Section identifier matching RawSection.id */
  sectionId: string;
  /** Order index of the section (1-based) */
  sectionOrder: number;
  facet: string;
  reverse: boolean;
  text: string;
}

// ── Load from JSON ──────────────────────────────────────────────────────────

const bank = rawBank as unknown as RawBank;

export const PRI_BANK = bank;
export const PRI_SECTIONS: RawSection[] = [...bank.sections].sort((a, b) => a.order - b.order);
export const SCALE_LABELS: Record<string, string> = bank.scale.labels;
export const GLOBAL_CLAIM_BOUNDARY: string = bank.global_claim_boundary;
export const MODULE_INTRO: string = bank.intro;

/** All 76 items in section order, each tagged with sectionId + sectionOrder. */
export const ALL_PRI_ITEMS: PriItem[] = PRI_SECTIONS.flatMap((sec) =>
  sec.items.map((item) => ({
    id: item.id,
    sectionId: sec.id,
    sectionOrder: sec.order,
    facet: item.facet,
    reverse: item.reverse,
    text: item.text,
  })),
);

export const TOTAL_ITEMS = ALL_PRI_ITEMS.length; // 76

// Per-section item arrays (used by scoring + UI)
export const SECTION_ITEMS: Record<string, PriItem[]> = Object.fromEntries(
  PRI_SECTIONS.map((sec) => [sec.id, ALL_PRI_ITEMS.filter((i) => i.sectionId === sec.id)]),
);

// Section id constants for readability
export const SEC_RICHNESS              = 'psychological_richness';
export const SEC_CURIOSITY             = 'curiosity';
export const SEC_REFLECTION            = 'self_reflection_insight';
export const SEC_NARRATIVE             = 'narrative_identity';
export const SEC_EMOTIONAL_GRANULARITY = 'emotional_granularity';

const SECTION_IDS = PRI_SECTIONS.map((s) => s.id); // ordered

/** Index of the first item in each section (flat ALL_PRI_ITEMS index). */
export const SECTION_START: Record<string, number> = (() => {
  let idx = 0;
  const out: Record<string, number> = {};
  for (const sec of PRI_SECTIONS) {
    out[sec.id] = idx;
    idx += sec.items.length;
  }
  return out;
})();

/** Flat indices where a section break fires (start of sections 2–5). */
export const SECTION_BOUNDARY_IDXS: number[] = PRI_SECTIONS.slice(1).map((s) => SECTION_START[s.id]);

// ── McAdams life-story prompts (after all Likert items) ────────────────────

export const MCADAMS_PROMPTS = [
  {
    key: 'high' as const,
    text: 'Think of a high point in your life — a moment where things felt particularly good, meaningful, or alive. In a few sentences, tell me what happened, how you felt, and why it stands out.',
  },
  {
    key: 'low' as const,
    text: 'Think of a low point in your life — a time where things were difficult, painful, or hard to carry. In a few sentences, tell me what happened, how you felt, and what it was like to go through it.',
  },
  {
    key: 'turning' as const,
    text: 'Think of a turning point — a moment where something shifted in who you are or how you see yourself. In a few sentences, tell me what changed and how you understood it afterward.',
  },
] as const;

// ── Scoring ─────────────────────────────────────────────────────────────────

export type PriAnswers = Record<string, number | null | undefined>;

export interface SectionScore {
  raw: number;
  normalized: number; // 0–1
  answered: number;
  total: number;
  band: string;
  band_desc: string;
}

type BandDef = { threshold: number; name: string; desc: string };

const RICHNESS_BANDS: BandDef[] = [
  { threshold: 0.60, name: 'High richness',     desc: 'Your life has significant variety and perspective-change — the hallmarks of psychological richness.' },
  { threshold: 0.35, name: 'Moderate richness',  desc: 'Your life shows some psychological variety, with a blend of familiar ground and occasional novelty.' },
  { threshold: 0,    name: 'Lower richness',     desc: 'Your life currently reads as more stable than varied — comfort and meaning may outweigh novelty and perspective-change.' },
];
const CURIOSITY_BANDS: BandDef[] = [
  { threshold: 0.60, name: 'High curiosity',    desc: 'A strong curiosity profile — drawn to discovery, depth, or understanding in meaningful ways.' },
  { threshold: 0.35, name: 'Moderate curiosity', desc: 'A mixed curiosity profile — some flavours active, others quieter.' },
  { threshold: 0,    name: 'Lower curiosity',   desc: 'A more contained curiosity profile — less drawn to novelty, uncertainty, and open-ended exploration right now.' },
];
const REFLECTION_BANDS: BandDef[] = [
  { threshold: 0.60, name: 'High reflection',    desc: 'You turn inward readily and often arrive at understanding; the quality of that reflection is worth noticing.' },
  { threshold: 0.35, name: 'Moderate reflection', desc: 'A moderate self-reflection profile — some inward turning, some moving on.' },
  { threshold: 0,    name: 'Lower reflection',   desc: 'You may tend to move through experience without extended reflection — not better or worse, but worth noticing.' },
];
const NARRATIVE_BANDS: BandDef[] = [
  { threshold: 0.60, name: 'Strong narrative identity',   desc: 'Your sense of who you are is well-grounded in the story of your life — coherent, continuous, owning its plot.' },
  { threshold: 0.35, name: 'Moderate narrative identity', desc: 'Some sense of life as a coherent ongoing story; the narrative is present but not always the central frame.' },
  { threshold: 0,    name: 'Looser narrative identity',   desc: 'Your self-report reads as less organised around a continuous personal story — you may experience yourself more as a moment-to-moment presence.' },
];
const GRANULARITY_BANDS: BandDef[] = [
  { threshold: 0.60, name: 'Higher granularity',   desc: 'You tend to make fine distinctions between emotional states — a precision that can help you navigate what you feel.' },
  { threshold: 0.35, name: 'Moderate granularity', desc: 'A middle range — some states arrive with clear labels, others as more of a blur.' },
  { threshold: 0,    name: 'Lower granularity',    desc: 'Feelings may tend to arrive as a general sense rather than named states — a different relationship with emotion, not a deficit.' },
];

const SECTION_BANDS: Record<string, BandDef[]> = {
  [SEC_RICHNESS]:              RICHNESS_BANDS,
  [SEC_CURIOSITY]:             CURIOSITY_BANDS,
  [SEC_REFLECTION]:            REFLECTION_BANDS,
  [SEC_NARRATIVE]:             NARRATIVE_BANDS,
  [SEC_EMOTIONAL_GRANULARITY]: GRANULARITY_BANDS,
};

function bandFor(normalized: number, defs: BandDef[]): { name: string; desc: string } {
  for (const def of defs) {
    if (normalized >= def.threshold) return { name: def.name, desc: def.desc };
  }
  return defs[defs.length - 1];
}

export function scoreSection(items: PriItem[], answers: PriAnswers): SectionScore {
  let raw = 0;
  let answered = 0;
  for (const item of items) {
    const v = answers[item.id];
    if (v !== null && v !== undefined) {
      raw += item.reverse ? 6 - Number(v) : Number(v);
      answered++;
    }
  }
  const min = items.length;
  const max = items.length * 5;
  const normalized = answered === 0 ? 0 : (raw - min) / (max - min);
  const band = bandFor(normalized, SECTION_BANDS[items[0]?.sectionId] ?? RICHNESS_BANDS);
  return { raw, normalized, answered, total: items.length, band: band.name, band_desc: band.desc };
}

// ── Curiosity facet sub-scores ─────────────────────────────────────────────

export interface CuriosityFacetScores {
  joyous_exploration: number;
  deprivation_sensitivity: number;
  stress_tolerance: number;
  social_curiosity: number;
  thrill_seeking: number;
}

const CURIOSITY_FACETS: Array<keyof CuriosityFacetScores> = [
  'joyous_exploration', 'deprivation_sensitivity', 'stress_tolerance',
  'social_curiosity', 'thrill_seeking',
];

export function scoreCuriosityFacets(answers: PriAnswers): CuriosityFacetScores {
  const items = SECTION_ITEMS[SEC_CURIOSITY];
  const out = {} as Record<string, number>;
  for (const facet of CURIOSITY_FACETS) {
    const facetItems = items.filter((i) => i.facet === facet);
    out[facet] = facetItems.length ? scoreSection(facetItems, answers).normalized : 0;
  }
  return out as CuriosityFacetScores;
}

// ── Reflection subscale sub-scores ─────────────────────────────────────────

export interface ReflectionFacetScores {
  self_reflection: number;
  insight: number;
}

export function scoreReflectionFacets(answers: PriAnswers): ReflectionFacetScores {
  const items = SECTION_ITEMS[SEC_REFLECTION];
  return {
    self_reflection: scoreSection(items.filter((i) => i.facet === 'self_reflection'), answers).normalized,
    insight:         scoreSection(items.filter((i) => i.facet === 'insight'),          answers).normalized,
  };
}

// ── Full result ─────────────────────────────────────────────────────────────

export interface PriResult {
  richness: SectionScore;
  curiosity: SectionScore;
  curiosity_facets: CuriosityFacetScores;
  reflection: SectionScore;
  reflection_facets: ReflectionFacetScores;
  narrative_identity: SectionScore;
  emotional_granularity: SectionScore;
  /** Exploratory aggregate across richness, curiosity, reflection, EG — NOT a validated composite.
   *  Narrative identity is reserved for the synthesis layer. */
  composite: number;
  engine_version: string;
}

export const PRI_ENGINE_VERSION = '1.1.0';

export function scorePri(answers: PriAnswers): PriResult {
  const richness               = scoreSection(SECTION_ITEMS[SEC_RICHNESS],              answers);
  const curiosity              = scoreSection(SECTION_ITEMS[SEC_CURIOSITY],             answers);
  const curiosity_facets       = scoreCuriosityFacets(answers);
  const reflection             = scoreSection(SECTION_ITEMS[SEC_REFLECTION],            answers);
  const reflection_facets      = scoreReflectionFacets(answers);
  const narrative_identity     = scoreSection(SECTION_ITEMS[SEC_NARRATIVE],             answers);
  const emotional_granularity  = scoreSection(SECTION_ITEMS[SEC_EMOTIONAL_GRANULARITY], answers);
  // Composite excludes narrative_identity (reserved for synthesis layer).
  const composite = (richness.normalized + curiosity.normalized + reflection.normalized + emotional_granularity.normalized) / 4;
  return {
    richness, curiosity, curiosity_facets,
    reflection, reflection_facets,
    narrative_identity, emotional_granularity, composite,
    engine_version: PRI_ENGINE_VERSION,
  };
}

/**
 * Wall 3 — rumination safeguard trigger (§B safety spec).
 * Deterministic from reflection_facets. Two conditions either fires it:
 *   - High self-reflection + low insight (≥0.75 / ≤0.375)
 *   - Gap between them (self_reflection − insight ≥ 0.375)
 */
export function shouldShowRuminationSafeguard(rf: ReflectionFacetScores | undefined | null): boolean {
  if (!rf) return false;
  return (rf.self_reflection >= 0.75 && rf.insight <= 0.375)
    || (rf.self_reflection - rf.insight >= 0.375);
}

/** Bounded plain-language summary for the report (LLM never sees scores). */
export function priBoundedSummary(
  result: PriResult,
  divergeReflection: { note: string; flags: string[] } | null,
  arcResult: { redemption: number; contamination: number } | null,
  divergeNarrative: { note: string; flags: string[] } | null,
): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const lines: string[] = [];

  lines.push(
    `This is the Inner Life (PRI) reflection — five sections of your inner world. Four are gathered into the composite; your life as a story is drawn together in the Whole Self synthesis.`,
  );
  lines.push(
    `**Richness** (how varied and perspective-changing your life has been): ${pct(result.richness.normalized)} — ${result.richness.band_desc}`,
  );
  lines.push(
    `**Curiosity** (the texture and style of your curiosity): ${pct(result.curiosity.normalized)} — ${result.curiosity.band_desc}`,
  );
  lines.push(
    `**Self-Reflection and Insight** (how and how well you turn inward): ${pct(result.reflection.normalized)} — ${result.reflection.band_desc}`,
  );
  lines.push(
    `**Emotional Granularity** (how finely you tell your feelings apart): ${pct(result.emotional_granularity.normalized)} — ${result.emotional_granularity.band_desc}`,
  );
  lines.push(
    `**Narrative Identity** (the coherence and themes of your life story — for the synthesis layer): ${pct(result.narrative_identity.normalized)} — ${result.narrative_identity.band_desc}`,
  );

  if (divergeReflection?.flags.includes('self_report_text_diverge') && divergeReflection.note) {
    lines.push(`On self-reflection: ${divergeReflection.note}`);
  }
  if (divergeReflection?.flags.includes('rumination_over_reflection')) {
    lines.push(divergeReflection.note);
  }

  if (arcResult) {
    const dominant = arcResult.redemption > arcResult.contamination ? 'redemptive' : 'contamination';
    lines.push(
      `The shape of your life stories leans ${dominant} — the arc of your high, low, and turning points moves ${
        dominant === 'redemptive' ? 'toward better' : 'toward harder'
      } across the telling. This is an observation, not a verdict.`,
    );
  }
  if (divergeNarrative?.flags.includes('self_report_text_diverge') && divergeNarrative.note) {
    lines.push(`On narrative identity: ${divergeNarrative.note}`);
  }

  lines.push(
    `**The exploratory composite** (richness, curiosity, reflection, and emotional granularity) is ${pct(result.composite)} — a rough aggregate across four facets, not a validated single score. The sub-scores above are what matter.`,
  );
  lines.push(GLOBAL_CLAIM_BOUNDARY);
  return lines.join('\n\n');
}

// ── Cross-instrument context ───────────────────────────────────────────────

export const BIG_FIVE_NOTE =
  'Moderate overlap with Openness to Experience for the Psychological Richness and Curiosity sub-scales; Kashdan\'s joyous exploration and stress-tolerance dimensions are conceptually related to Openness. Thrill-seeking has some overlap with Extraversion. Self-reflection does not map cleanly to any Big Five factor; insight and narrative coherence are orthogonal to the Big Five. PRI\'s four sub-scales are not redundant with any single Big Five trait.';

export const WS_RELATIONSHIP =
  'PRI is the inner-life anchor of the Whole Self model — it measures the depth and character of a person\'s introspective, experiential, and narrative engagement. Psychological richness and curiosity describe how the person meets the world; self-reflection and insight describe how they process what they find; narrative identity is the integrating thread that makes the other three into a coherent personal story.';
