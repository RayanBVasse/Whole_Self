/**
 * PRI (Inner Life) scoring engine — deterministic, no LLM.
 *
 * IMPORTANT — PLACEHOLDER ITEMS:
 * All questionnaire items are stubs pending commercial-use licence confirmation
 * for PRLQ (Oishi), 5DCR (Kashdan), SRIS (Grant/Silvia), and NISE
 * (McLean/Hauser/Adler 2024). The flow, scoring scaffold, and reporting
 * structure are fully built; only the item TEXT waits for written permission.
 * When a licence lands, drop the real items into that block and remove the
 * [[…]] markers. See PRI_Module_Build_Plan.md §0 and §6.
 *
 * Four sub-scales reported IN PARALLEL (not one factor — Risk B):
 *   Block A · Richness     (PRLQ)    12 items  → 5-pt Likert
 *   Block B · Curiosity    (5DCR)    25 items  → 5-pt Likert, 5 sub-dims
 *   Block C · Reflection   (SRIS)    12 items  → 5-pt Likert, 2 subscales
 *   Block D · Narrative Id (NISE)    22 items  → 5-pt Likert
 * Plus 3 McAdams free-text prompts after Block D (handled in priUi.ts).
 *
 * Bands are PLACEHOLDER, flagged for norm-refinement once real scale norms
 * are available. Composite = exploratory mean of the four normalised scores,
 * explicitly NOT a unitary construct.
 */

export const PRI_ENGINE_VERSION = '0.1.0-placeholder';

// ── Item types ─────────────────────────────────────────────────────────────

export interface PriItem {
  id: string;
  block: 'A' | 'B' | 'C' | 'D';
  text: string;
  reverse: boolean;
  /** 5DCR sub-dimension (Block B only). */
  subdim?: 'joyous_exploration' | 'deprivation_sensitivity' | 'stress_tolerance' | 'social_curiosity' | 'thrill_seeking';
  /** SRIS subscale (Block C only). */
  subscale?: 'self_reflection' | 'insight';
}

// ── Block A — Psychological Richness (PRLQ, ~12 items) ───────────────────
// PLACEHOLDER: item text pending Oishi et al. PRLQ short-form licence.

export const BLOCK_A_ITEMS: PriItem[] = Array.from({ length: 12 }, (_, i) => ({
  id: `PRA${String(i + 1).padStart(2, '0')}`,
  block: 'A' as const,
  text: `[[PRLQ item ${i + 1} — pending licence: Oishi et al. PRLQ short form]]`,
  reverse: false,
}));

// ── Block B — Curiosity (Kashdan 5DCR, 25 items, 5 per sub-dim) ──────────
// PLACEHOLDER: item text pending Kashdan et al. 5DCR licence.

const B_SUBDIMS: Array<PriItem['subdim']> = [
  'joyous_exploration', 'deprivation_sensitivity', 'stress_tolerance',
  'social_curiosity', 'thrill_seeking',
];
const B_SUBDIM_LABEL: Record<string, string> = {
  joyous_exploration: 'Joyous Exploration',
  deprivation_sensitivity: 'Deprivation Sensitivity',
  stress_tolerance: 'Stress Tolerance',
  social_curiosity: 'Social Curiosity',
  thrill_seeking: 'Thrill Seeking',
};

export const BLOCK_B_ITEMS: PriItem[] = B_SUBDIMS.flatMap((sd, si) =>
  Array.from({ length: 5 }, (_, i) => ({
    id: `PRB_${sd!.slice(0, 2).toUpperCase()}${i + 1}`,
    block: 'B' as const,
    subdim: sd,
    text: `[[5DCR · ${B_SUBDIM_LABEL[sd!]} item ${i + 1} — pending licence: Kashdan et al. 5DCR]]`,
    reverse: false,
  })),
);

// ── Block C — Self-Reflection & Insight (SRIS, 12 items) ─────────────────
// PLACEHOLDER: item text pending Grant/Silvia SRIS short-form licence.

const C_SUBSCALES: Array<{ sub: PriItem['subscale']; label: string; n: number }> = [
  { sub: 'self_reflection', label: 'Self-Reflection', n: 6 },
  { sub: 'insight',         label: 'Insight',          n: 6 },
];

export const BLOCK_C_ITEMS: PriItem[] = C_SUBSCALES.flatMap(({ sub, label, n }) =>
  Array.from({ length: n }, (_, i) => ({
    id: `PRC_${sub!.slice(0, 2).toUpperCase()}${i + 1}`,
    block: 'C' as const,
    subscale: sub,
    text: `[[SRIS · ${label} item ${i + 1} — pending licence: Grant/Silvia SRIS short form]]`,
    reverse: false,
  })),
);

// ── Block D — Narrative Identity (NISE, 22 items) ────────────────────────
// PLACEHOLDER: item text pending McLean/Hauser/Adler NISE 2024 licence.

export const BLOCK_D_ITEMS: PriItem[] = Array.from({ length: 22 }, (_, i) => ({
  id: `PRD${String(i + 1).padStart(2, '0')}`,
  block: 'D' as const,
  text: `[[NISE item ${i + 1} — pending licence: McLean/Hauser/Adler NISE 2024]]`,
  reverse: false,
}));

// ── Flat item array (order defines presentation) ─────────────────────────
export const ALL_PRI_ITEMS: PriItem[] = [
  ...BLOCK_A_ITEMS,  // indices 0-11
  ...BLOCK_B_ITEMS,  // indices 12-36
  ...BLOCK_C_ITEMS,  // indices 37-48
  ...BLOCK_D_ITEMS,  // indices 49-70
];

export const TOTAL_LIKERT_ITEMS = ALL_PRI_ITEMS.length; // 71

/** Index of the first item in each block. */
export const BLOCK_START: Record<string, number> = { A: 0, B: 12, C: 37, D: 49 };

/** Indices where an Explore interlude fires (first item of block B, C, D). */
export const BLOCK_BOUNDARY_IDXS = [12, 37, 49];

/** McAdams life-story prompts (Block D, after NISE items). */
export const MCADAMS_PROMPTS = [
  {
    key: 'high',
    text: 'Think of a high point in your life — a moment where things felt particularly good, meaningful, or alive. In a few sentences, tell me what happened, how you felt, and why it stands out.',
  },
  {
    key: 'low',
    text: 'Think of a low point in your life — a time where things were difficult, painful, or hard to carry. In a few sentences, tell me what happened, how you felt, and what it was like to go through it.',
  },
  {
    key: 'turning',
    text: 'Think of a turning point — a moment where something shifted in who you are or how you see yourself. In a few sentences, tell me what changed and how you understood it afterward.',
  },
] as const;

// ── Scoring ───────────────────────────────────────────────────────────────

export type PriAnswers = Record<string, number | null | undefined>;

export interface BlockScore {
  raw: number;
  normalized: number; // 0–1, (raw - min) / (max - min)
  answered: number;
  total: number;
  band: string;
  band_desc: string;
}

// Placeholder bands — pending published scale norms. All flagged.
const PLACEHOLDER_FLAG = '(placeholder — pending published scale norms)';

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
  { threshold: 0.60, name: 'Strong narrative identity',    desc: 'Your sense of who you are is well-grounded in the story of your life — coherent, continuous, owning its plot.' },
  { threshold: 0.35, name: 'Moderate narrative identity',  desc: 'Some sense of life as a coherent ongoing story; the narrative is present but not always the central frame.' },
  { threshold: 0,    name: 'Looser narrative identity',    desc: 'Your self-report reads as less organised around a continuous personal story — you may experience yourself more as a moment-to-moment presence.' },
];

const BLOCK_BANDS: Record<string, BandDef[]> = {
  A: RICHNESS_BANDS, B: CURIOSITY_BANDS, C: REFLECTION_BANDS, D: NARRATIVE_BANDS,
};

function bandFor(normalized: number, defs: BandDef[]): { name: string; desc: string } {
  for (const def of defs) {
    if (normalized >= def.threshold) return { name: def.name, desc: def.desc };
  }
  return { name: defs[defs.length - 1].name, desc: defs[defs.length - 1].desc };
}

export function scoreBlock(items: PriItem[], answers: PriAnswers): BlockScore {
  let raw = 0;
  let answered = 0;
  for (const item of items) {
    const v = answers[item.id];
    if (v !== null && v !== undefined) {
      const n = Number(v);
      raw += item.reverse ? 6 - n : n;
      answered++;
    }
  }
  const min = items.length;
  const max = items.length * 5;
  const normalized = answered === 0 ? 0 : (raw - min) / (max - min);
  const band = bandFor(normalized, BLOCK_BANDS[items[0]?.block ?? 'A']);
  return { raw, normalized, answered, total: items.length, band: `${band.name} ${PLACEHOLDER_FLAG}`, band_desc: band.desc };
}

// ── 5DCR sub-dimension scores (Block B) ───────────────────────────────────

export interface CuriositySubScores {
  joyous_exploration: number;   // 0–1
  deprivation_sensitivity: number;
  stress_tolerance: number;
  social_curiosity: number;
  thrill_seeking: number;
}

export function scoreCuriositySubDims(answers: PriAnswers): CuriositySubScores {
  const out = {} as Record<string, number>;
  for (const sd of B_SUBDIMS) {
    const items = BLOCK_B_ITEMS.filter((i) => i.subdim === sd);
    const s = scoreBlock(items, answers);
    out[sd!] = s.normalized;
  }
  return out as unknown as CuriositySubScores;
}

// ── SRIS subscale scores (Block C) ───────────────────────────────────────

export interface ReflectionSubScores {
  self_reflection: number; // 0–1  (Channel 2 cross-validated in v1)
  insight: number;          // 0–1  (self-report only in v1)
}

export function scoreReflectionSubScales(answers: PriAnswers): ReflectionSubScores {
  const out = {} as Record<string, number>;
  for (const { sub } of C_SUBSCALES) {
    const items = BLOCK_C_ITEMS.filter((i) => i.subscale === sub);
    out[sub!] = scoreBlock(items, answers).normalized;
  }
  return out as unknown as ReflectionSubScores;
}

// ── Full scoring result ───────────────────────────────────────────────────

export interface PriResult {
  richness: BlockScore;
  curiosity: BlockScore;
  curiosity_subdims: CuriositySubScores;
  reflection: BlockScore;
  reflection_subdims: ReflectionSubScores;
  narrative_identity: BlockScore;
  /** Exploratory aggregate — explicitly NOT a unitary construct. 0–1. */
  composite: number;
  engine_version: string;
}

export function scorePri(answers: PriAnswers): PriResult {
  const richness = scoreBlock(BLOCK_A_ITEMS, answers);
  const curiosity = scoreBlock(BLOCK_B_ITEMS, answers);
  const curiosity_subdims = scoreCuriositySubDims(answers);
  const reflection = scoreBlock(BLOCK_C_ITEMS, answers);
  const reflection_subdims = scoreReflectionSubScales(answers);
  const narrative_identity = scoreBlock(BLOCK_D_ITEMS, answers);
  const composite = (richness.normalized + curiosity.normalized + reflection.normalized + narrative_identity.normalized) / 4;
  return {
    richness, curiosity, curiosity_subdims,
    reflection, reflection_subdims,
    narrative_identity, composite,
    engine_version: PRI_ENGINE_VERSION,
  };
}

/** Plain-language bounded summary (schema-templated; LLM never sees scores). */
export function priBoundedSummary(
  result: PriResult,
  divergeReflection: { note: string; flags: string[] } | null,
  arcResult: { redemption: number; contamination: number } | null,
  divergeNarrative: { note: string; flags: string[] } | null,
): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const lines: string[] = [];

  lines.push(
    `This is the Inner Life (PRI) reflection — four adjacent facets of your inner world, reported separately, not as a single number.`,
  );
  lines.push(
    `Richness (how varied and perspective-changing your life has been): ${pct(result.richness.normalized)} — ${result.richness.band_desc}`,
  );
  lines.push(
    `Curiosity (the texture and style of your curiosity): ${pct(result.curiosity.normalized)} — ${result.curiosity.band_desc}`,
  );
  lines.push(
    `Self-Reflection and Insight (how and how well you turn inward): ${pct(result.reflection.normalized)} — ${result.reflection.band_desc}`,
  );
  lines.push(
    `Narrative Identity (how organised your sense of self is around your life story): ${pct(result.narrative_identity.normalized)} — ${result.narrative_identity.band_desc}`,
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
    `The exploratory composite (breadth of inner-life development) is ${pct(result.composite)} — this is a rough aggregate across four quite different facets, not a validated single score. The sub-scores above are what matter.`,
  );
  lines.push(
    `All bands are placeholders pending the real published-scale norms; the shape of the profile is more meaningful than the exact levels. This is a reflective instrument, not a clinical assessment.`,
  );
  return lines.join('\n\n');
}
