/**
 * PFI (Persona) scoring engine — deterministic, no LLM.
 *
 * Phase 1: 18 dispositional items across 5 facets (1–5 scale, reverse-scored where flagged).
 *   Facets: self_monitoring, audience_awareness, cross_context_consistency,
 *           presentation_effort, felt_alignment.
 *
 * Phase 2: contexts grid — user names 3–6 real settings, rates each on 4 items.
 *   7 indices computed from those ratings, all deterministic, anchored to
 *   the user's own labels (most_me_context / least_me_context use verbatim label).
 *
 * Report: per-facet normalised means + descriptive index language only.
 * NO composite, NO authenticity verdict, NO "you are fragmented" framing.
 * Anti-pathologizing note (see pfi_items.json) is load-bearing.
 */
import rawBank from './pfi_items.json';

// ── JSON types ─────────────────────────────────────────────────────────────

interface RawItem {
  id: string;
  facet: string;
  reverse: boolean;
  text: string;
}

interface RawPerContextItem {
  key: string;
  text: string;
  low: string;
  high: string;
}

interface RawBank {
  module: string;
  module_title: string;
  scale: { min: number; max: number; labels: Record<string, string> };
  global_claim_boundary: string;
  anti_pathologizing_note: string;
  disclaimer: string;
  intro: string;
  phase1_dispositional: {
    title: string;
    intro: string;
    provenance: { constructs: string; source: string; status: string; claim_boundary: string };
    items: RawItem[];
  };
  phase2_contexts_grid: {
    title: string;
    intro: string;
    elicitation: {
      prompt: string;
      min_contexts: number;
      max_contexts: number;
      suggested_labels: string[];
      allow_custom: boolean;
      custom_placeholder: string;
    };
    per_context_items: RawPerContextItem[];
    indices: Record<string, string>;
    index_note: string;
  };
}

// ── Load ───────────────────────────────────────────────────────────────────

const bank = rawBank as unknown as RawBank;

export const PFI_BANK = bank;
export const PHASE1 = bank.phase1_dispositional;
export const PHASE2 = bank.phase2_contexts_grid;
export const ELICITATION = PHASE2.elicitation;
export const GLOBAL_CLAIM_BOUNDARY: string = bank.global_claim_boundary;
export const MODULE_INTRO: string = bank.intro;
export const DISCLAIMER: string = bank.disclaimer;
export const SCALE_LABELS: Record<string, string> = bank.scale.labels;

export const PHASE1_ITEMS: PfiItem[] = PHASE1.items.map((i) => ({
  id: i.id,
  facet: i.facet,
  reverse: i.reverse,
  text: i.text,
}));

export const PER_CONTEXT_ITEMS: PerContextItem[] = PHASE2.per_context_items.map((i) => ({
  key: i.key,
  text: i.text,
  low: i.low,
  high: i.high,
}));

export const SUGGESTED_LABELS: string[] = ELICITATION.suggested_labels;
export const MIN_CONTEXTS: number = ELICITATION.min_contexts;
export const MAX_CONTEXTS: number = ELICITATION.max_contexts;
export const TOTAL_PHASE1 = PHASE1_ITEMS.length; // 18
export const RATING_KEYS = ['feels_like_me', 'editing', 'effort', 'seen'] as const;

// ── Exported types ─────────────────────────────────────────────────────────

export interface PfiItem {
  id: string;
  facet: string;
  reverse: boolean;
  text: string;
}

export interface PerContextItem {
  key: string;
  text: string;
  low: string;
  high: string;
}

export type PfiAnswers = Record<string, number>;
export type RatingKey = (typeof RATING_KEYS)[number];

export interface PfiContextEntry {
  label: string;
  feels_like_me?: number;
  editing?: number;
  effort?: number;
  seen?: number;
}

export interface Phase1FacetScores {
  self_monitoring: number;
  audience_awareness: number;
  cross_context_consistency: number;
  presentation_effort: number;
  felt_alignment: number;
}

export interface PfiIndices {
  persona_variability: number;
  mean_felt_self: number;
  mean_editing: number;
  mean_effort: number;
  felt_self_range: number;
  most_me_context: string;
  least_me_context: string;
  context_count: number;
}

export interface PfiResult {
  phase1_facets: Phase1FacetScores;
  indices: PfiIndices;
  contexts: PfiContextEntry[];
  engine_version: string;
}

export const PFI_ENGINE_VERSION = '1.0.0';

// ── Scoring helpers ────────────────────────────────────────────────────────

function scoreFacet(items: PfiItem[], facet: string, answers: PfiAnswers): number {
  const fi = items.filter((i) => i.facet === facet);
  if (!fi.length) return 0;
  let raw = 0;
  let answered = 0;
  for (const item of fi) {
    const v = answers[item.id];
    if (v !== null && v !== undefined) {
      raw += item.reverse ? 6 - Number(v) : Number(v);
      answered++;
    }
  }
  if (!answered) return 0;
  const min = fi.length;
  const max = fi.length * 5;
  return (raw - min) / (max - min);
}

function stdDev(values: number[]): number {
  if (values.length < 2) return 0;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length;
  return Math.sqrt(variance);
}

// ── Main scoring ──────────────────────────────────────────────────────────

export function scorePfi(answers: PfiAnswers, contexts: PfiContextEntry[]): PfiResult {
  // Phase 1 facets
  const phase1_facets: Phase1FacetScores = {
    self_monitoring:          scoreFacet(PHASE1_ITEMS, 'self_monitoring',          answers),
    audience_awareness:       scoreFacet(PHASE1_ITEMS, 'audience_awareness',       answers),
    cross_context_consistency: scoreFacet(PHASE1_ITEMS, 'cross_context_consistency', answers),
    presentation_effort:      scoreFacet(PHASE1_ITEMS, 'presentation_effort',      answers),
    felt_alignment:           scoreFacet(PHASE1_ITEMS, 'felt_alignment',           answers),
  };

  // Phase 2 indices from contexts
  const rated = contexts.filter((c) => c.feels_like_me !== undefined);
  const flm = rated.map((c) => c.feels_like_me as number);
  const editing = rated.map((c) => c.editing ?? 3);
  const effort = rated.map((c) => c.effort ?? 3);

  const mean = (arr: number[]) =>
    arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

  let most_me_context = '';
  let least_me_context = '';
  if (flm.length > 0) {
    const maxVal = Math.max(...flm);
    const minVal = Math.min(...flm);
    most_me_context  = rated.find((c) => c.feels_like_me === maxVal)?.label ?? '';
    least_me_context = rated.find((c) => c.feels_like_me === minVal)?.label ?? '';
  }

  const indices: PfiIndices = {
    persona_variability: stdDev(flm),
    mean_felt_self:      mean(flm),
    mean_editing:        mean(editing),
    mean_effort:         mean(effort),
    felt_self_range:     flm.length > 0 ? Math.max(...flm) - Math.min(...flm) : 0,
    most_me_context,
    least_me_context,
    context_count:       rated.length,
  };

  return { phase1_facets, indices, contexts, engine_version: PFI_ENGINE_VERSION };
}

// ── Facet descriptions (non-evaluative) ───────────────────────────────────

const FACET_META: Record<string, { label: string; high: string; low: string }> = {
  self_monitoring: {
    label: 'Self-monitoring',
    high: 'you tend to read and adapt to different rooms and audiences',
    low:  'you tend to bring much the same self to most situations',
  },
  audience_awareness: {
    label: 'Audience awareness',
    high: "you're usually conscious of how you're coming across",
    low:  'you rarely give much thought to how others are perceiving you',
  },
  cross_context_consistency: {
    label: 'Cross-context consistency',
    high: 'the self your different audiences see is much the same person',
    low:  'you notice a meaningful difference between how you are in different contexts',
  },
  presentation_effort: {
    label: 'Presentation effort',
    high: 'keeping up how you present yourself takes real effort in a number of settings',
    low:  'being yourself across settings tends to feel natural and low-effort',
  },
  felt_alignment: {
    label: 'Felt alignment',
    high: 'in most of your life you feel a gap between who you show and who you are',
    low:  'in most settings you feel you can show who you really are',
  },
};

export function getFacetLabel(facet: string): string {
  return FACET_META[facet]?.label ?? facet;
}

function describeFacet(facet: string, score: number): string {
  const meta = FACET_META[facet];
  if (!meta) return '';
  if (score >= 0.6) return meta.high;
  if (score <= 0.4) return meta.low;
  return `your tendency here sits in the middle — neither strongly ${meta.high.split(' ')[4] ?? 'high'} nor strongly ${meta.low.split(' ')[4] ?? 'low'}`;
}

// ── Variability language (anti-pathologizing) ─────────────────────────────

function describeVariability(sd: number): string {
  if (sd < 0.4) return 'you stay notably consistent across your settings';
  if (sd < 0.9) return 'you show some variation across settings';
  return 'you show quite different sides in different settings';
}

function variabilityCounterReading(sd: number): string {
  if (sd < 0.4) return 'A consistent self can be a reliable anchor — and in some contexts, staying the same takes its own kind of effort.';
  if (sd < 0.9) return 'Moderate variation is the most common pattern — neither fixed nor fluid, but contextually responsive.';
  return 'A wide range can reflect skilful adaptation as easily as strain — only you can say which. For many people, strong variation is simply how they move well across different worlds.';
}

function describeMean(mean: number, low: string, high: string): string {
  if (mean <= 2.2) return `on the lower end (closer to "${low}")`;
  if (mean >= 3.8) return `on the higher end (closer to "${high}")`;
  return 'in the middle of the scale';
}

// ── Bounded summary (deterministic) ──────────────────────────────────────

export function pfiBoundedSummary(result: PfiResult): string {
  const { phase1_facets: f1, indices: ix } = result;
  const lines: string[] = [];

  lines.push(
    'This is your Persona (PFI) reflection — exploratory lenses on how you present yourself across the different parts of your life. There is no right answer here, and no better way to be.',
  );

  // Phase 1 facet summary
  lines.push(
    '**Self-presentation tendencies:**\n' +
    `${getFacetLabel('self_monitoring')}: ${describeFacet('self_monitoring', f1.self_monitoring)}.\n` +
    `${getFacetLabel('audience_awareness')}: ${describeFacet('audience_awareness', f1.audience_awareness)}.\n` +
    `${getFacetLabel('cross_context_consistency')}: ${describeFacet('cross_context_consistency', f1.cross_context_consistency)}.\n` +
    `${getFacetLabel('presentation_effort')}: ${describeFacet('presentation_effort', f1.presentation_effort)}.\n` +
    `${getFacetLabel('felt_alignment')}: ${describeFacet('felt_alignment', f1.felt_alignment)}.`,
  );

  // Phase 2 — contexts summary
  if (ix.context_count > 0) {
    const mostLeast = ix.most_me_context && ix.least_me_context && ix.most_me_context !== ix.least_me_context
      ? `Your sense of being yourself was highest in "${ix.most_me_context}" and lowest in "${ix.least_me_context}".`
      : ix.most_me_context
        ? `The setting where you felt most like yourself was "${ix.most_me_context}".`
        : '';

    lines.push(
      `**Your settings** — you named ${ix.context_count} setting${ix.context_count !== 1 ? 's' : ''}. ` +
      mostLeast +
      ` Across these, ${describeVariability(ix.persona_variability)} — this is a descriptive range, not a measure of authenticity.`,
    );

    const editLine = ix.mean_editing > 1
      ? `Editing yourself: ${describeMean(ix.mean_editing, 'not at all', 'a great deal')}.`
      : '';
    const effortLine = ix.mean_effort > 1
      ? `Effort to present yourself: ${describeMean(ix.mean_effort, 'none', 'a lot')}.`
      : '';
    if (editLine || effortLine) {
      lines.push([editLine, effortLine].filter(Boolean).join(' ') +
        (ix.mean_editing >= 3.5 || ix.mean_effort >= 3.5
          ? ' Presenting yourself takes effort in several settings — that\'s worth noticing, without concluding anything about why. The context matters, and only you have it.'
          : ''));
    }

    lines.push(`Another reading: ${variabilityCounterReading(ix.persona_variability)}`);
  }

  lines.push(GLOBAL_CLAIM_BOUNDARY);
  return lines.join('\n\n');
}

// ── Follow-up questions (KB-signal-based) ─────────────────────────────────

export interface Followup {
  priority: number;
  id: string;
  question: string;
  reason: string;
}

/** Max follow-up questions surfaced per session. Capped at 2 (no narrative anchor). */
export const MAX_FOLLOWUPS = 2;

interface PfiFollowupRule {
  priority: number;
  id: string;
  question: string | ((r: PfiResult) => string);
  reason: string;
  when(r: PfiResult): boolean;
}

const PFI_FOLLOWUP_TABLE: PfiFollowupRule[] = [
  {
    priority: 1,
    id: 'PFI_least_me',
    question: (r) => `You felt least like yourself in "${r.indices.least_me_context}". What happens there that creates that gap?`,
    reason: 'named least_me_context — specific anchor for reflection on presentation strain',
    when: (r) => !!r.indices.least_me_context && r.indices.context_count >= 2,
  },
  {
    priority: 2,
    id: 'PFI_effort_gap',
    question: "Keeping up how you present yourself takes real effort — and you also notice a gap between who you show and who you are. Does the effort feel like it's bridging that gap, or more like it's maintaining it?",
    reason: 'high presentation_effort + high felt_alignment — potential ongoing strain',
    when: (r) => r.phase1_facets.presentation_effort >= 0.6 && r.phase1_facets.felt_alignment >= 0.55,
  },
  {
    priority: 2,
    id: 'PFI_variability_strain',
    question: "You show quite different sides in different settings, and a gap between shown self and real self is notable. Is that variation a choice in each setting, or does some of it feel more obligatory?",
    reason: 'high persona_variability + high felt_alignment — variation may carry a cost',
    when: (r) => r.indices.persona_variability >= 0.9 && r.phase1_facets.felt_alignment >= 0.55,
  },
  {
    priority: 3,
    id: 'PFI_monitor_consistent',
    question: "You're highly attuned to reading rooms and adapting — yet the self different audiences see is largely the same person. How do you hold that?",
    reason: 'high self_monitoring + high cross_context_consistency — stable-adapter profile worth surfacing',
    when: (r) =>
      r.phase1_facets.self_monitoring >= 0.65 &&
      r.phase1_facets.cross_context_consistency >= 0.65,
  },
  {
    priority: 3,
    id: 'PFI_most_me',
    question: (r) => `You felt most like yourself in "${r.indices.most_me_context}". What does that setting make possible that others don't?`,
    reason: 'named most_me_context — explore conditions under which authenticity feels available',
    when: (r) =>
      !!r.indices.most_me_context &&
      r.indices.context_count >= 2 &&
      !!r.indices.least_me_context,
  },
  {
    priority: 4,
    id: 'PFI_open',
    question: "Looking across all your settings — is there one the results surprised you on, or that you'd want to sit with more?",
    reason: 'fallback',
    when: () => true,
  },
];

export function selectFollowups(result: PfiResult): Followup[] {
  const cands = PFI_FOLLOWUP_TABLE
    .filter((r) => r.when(result))
    .map((r) => ({
      priority: r.priority,
      id: r.id,
      question: typeof r.question === 'function' ? r.question(result) : r.question,
      reason: r.reason,
    }));
  cands.sort((a, b) => a.priority - b.priority);
  return cands.slice(0, MAX_FOLLOWUPS);
}

// ── Cross-instrument context ───────────────────────────────────────────────

export const BIG_FIVE_NOTE =
  'Weak to moderate Big Five overlap on the self-monitoring facet only. Self-monitoring (Snyder, 1974) has been linked to Extraversion (moderate) and Openness (weak). Presentation effort may correlate with Neuroticism. However, self-monitoring is a behavioural tendency — how much you adapt to context — not a dispositional trait; the constructs are meaningfully distinct.';

export const WS_RELATIONSHIP =
  'PFI describes the contextual faces of the self — the personas deployed across different settings. Together with STI (the solitary self) and PRI (inner life), it frames the self as a system with an inside and multiple outsides. PFI is the interface layer: how the interior is filtered and presented to the social world.';
