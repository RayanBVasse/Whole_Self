/**
 * BTI (Beyond Tribes) scoring engine — deterministic, no LLM.
 *
 * Phase 1 · Belonging dimensions (31 items — Category 8, Exchange 7, Relational 8, Autonomous 8)
 *   Four dimensions: category, relational, exchange, autonomous
 *   One reverse item: BTI-O-17 (honoured as reverse=true per author; direction flagged in JSON).
 *   Dimension ratio: (raw − n_items) / (n_items × 4) → 0 when all 1s, 1 when all 5s.
 *   Configurations: Fused (high Category) · Communal (high Relational) ·
 *                   Transactional (high Exchange) · Autonomous (high Autonomous).
 *   Motif threshold: ≥ 0.60. Graded: 0.60–0.79 = "leans"; ≥ 0.80 = "strong".
 *   Fallback (nothing ≥ 0.60): report balanced/mixed + name closest lean gently.
 *
 * Phase 2 · Bonding mechanisms (12 items, custom 1–3–5 anchor scale)
 *   One item per facet; scored as raw value 1–5; top channels identified.
 *
 * Phase 3 · Relational capacity (10 items, standard 1–5)
 *   Descriptive tendencies only.
 *
 * Phase 4 · Per-domain optional (0–5 domains, nourishing + constraining 1–5)
 *   High constraining / low nourishing flagged gently.
 *
 * HARD RULES:
 *   No type assignment. No developmental arc. No clinical language.
 *   Every dimension gets gifts AND costs. Autonomy is not the goal.
 *   Recognition only, never prescription.
 */
import rawBank from './bti_items.json';

// ── JSON types ─────────────────────────────────────────────────────────────

interface RawPhase1Item {
  id: string;
  dimension: string;
  reverse: boolean;
  text: string;
  flag?: string;
}

interface RawPhase2Item {
  id: string;
  facet: string;
  text: string;
}

interface RawPhase3Item {
  id: string;
  facet: string;
  text: string;
}

interface RawDomainItem {
  key: string;
  text: string;
  low: string;
  high: string;
}

interface RawBank {
  module: string;
  module_title: string;
  scale: { min: number; max: number; labels: Record<string, string> };
  assessment_modes: { quick: string; complete: string };
  global_claim_boundary: string;
  disclaimer: string;
  intro: string;
  phase1_patterns: {
    title: string;
    intro: string;
    provenance: { framework: string; source: string; status: string; claim_boundary: string };
    dimensions: Record<string, string>;
    items: RawPhase1Item[];
  };
  phase2_mechanisms: {
    title: string;
    intro: string;
    scale_override: Record<string, string>;
    provenance: { construct: string; source: string; status: string; claim_boundary: string };
    items: RawPhase2Item[];
  };
  phase3_capacity: {
    title: string;
    intro: string;
    provenance: { construct: string; source: string; status: string; claim_boundary: string };
    items: RawPhase3Item[];
  };
  phase4_domains_optional: {
    title: string;
    note: string;
    domains: { min: number; max: number; allow_skip: boolean; options: string[] };
    per_domain_items: RawDomainItem[];
  };
}

// ── Load ───────────────────────────────────────────────────────────────────

const bank = rawBank as unknown as RawBank;

export const BTI_BANK = bank;
export const PHASE1 = bank.phase1_patterns;
export const PHASE2 = bank.phase2_mechanisms;
export const PHASE3 = bank.phase3_capacity;
export const PHASE4 = bank.phase4_domains_optional;
export const GLOBAL_CLAIM_BOUNDARY: string = bank.global_claim_boundary;
export const MODULE_INTRO: string = bank.intro;
export const DISCLAIMER: string = bank.disclaimer;
export const SCALE_LABELS: Record<string, string> = bank.scale.labels;
export const MECHANISM_SCALE: Record<string, string> = bank.phase2_mechanisms.scale_override;
export const DOMAIN_OPTIONS: string[] = bank.phase4_domains_optional.domains.options;
export const PER_DOMAIN_ITEMS: DomainItem[] = bank.phase4_domains_optional.per_domain_items.map(
  (i) => ({ key: i.key, text: i.text, low: i.low, high: i.high }),
);

export const PHASE1_ITEMS: BtiPhase1Item[] = PHASE1.items.map((i) => ({
  id: i.id,
  dimension: i.dimension,
  reverse: i.reverse,
  text: i.text,
  flag: i.flag,
}));

export const PHASE2_ITEMS: BtiPhase2Item[] = PHASE2.items.map((i) => ({
  id: i.id,
  facet: i.facet,
  text: i.text,
}));

export const PHASE3_ITEMS: BtiPhase3Item[] = PHASE3.items.map((i) => ({
  id: i.id,
  facet: i.facet,
  text: i.text,
}));

export const TOTAL_PHASE1 = PHASE1_ITEMS.length; // 31
export const TOTAL_PHASE2 = PHASE2_ITEMS.length; // 12
export const TOTAL_PHASE3 = PHASE3_ITEMS.length; // 10
export const TOTAL_COMPLETE = TOTAL_PHASE1 + TOTAL_PHASE2 + TOTAL_PHASE3; // 53

export const DIMENSIONS = ['category', 'relational', 'exchange', 'autonomous'] as const;
export type Dimension = (typeof DIMENSIONS)[number];

export const DOMAIN_RATING_KEYS = ['nourishing', 'constraining'] as const;
export type DomainRatingKey = (typeof DOMAIN_RATING_KEYS)[number];

// ── Exported types ─────────────────────────────────────────────────────────

export interface BtiPhase1Item {
  id: string;
  dimension: string;
  reverse: boolean;
  text: string;
  flag?: string;
}

export interface BtiPhase2Item {
  id: string;
  facet: string;
  text: string;
}

export interface BtiPhase3Item {
  id: string;
  facet: string;
  text: string;
}

export interface DomainItem {
  key: string;
  text: string;
  low: string;
  high: string;
}

export type BtiMode = 'quick' | 'complete';
export type BtiAnswers = Record<string, number>;

export interface BtiDomainRating {
  domain: string;
  nourishing: number;
  constraining: number;
}

export interface Phase1Scores {
  category: number;
  relational: number;
  exchange: number;
  autonomous: number;
}

export interface BtiResult {
  mode: BtiMode;
  phase1: Phase1Scores;
  phase2_top: Array<{ facet: string; score: number }> | null;
  phase2_all: Record<string, number> | null;
  phase3_answers: BtiAnswers | null;
  phase4: BtiDomainRating[] | null;
  engine_version: string;
}

export const BTI_ENGINE_VERSION = '2.0.0';

// ── Phase 1 scoring ────────────────────────────────────────────────────────

function scoreDimension(dimension: string, answers: BtiAnswers): number {
  const items = PHASE1_ITEMS.filter((i) => i.dimension === dimension);
  if (!items.length) return 0;
  let raw = 0;
  let answered = 0;
  for (const item of items) {
    const v = answers[item.id];
    if (v !== null && v !== undefined) {
      raw += item.reverse ? 6 - Number(v) : Number(v);
      answered++;
    }
  }
  if (!answered) return 0;
  const min = items.length;
  const max = items.length * 5;
  return (raw - min) / (max - min);
}

// ── Phase 2 scoring ────────────────────────────────────────────────────────

function scoreMechanisms(answers: BtiAnswers): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const item of PHASE2_ITEMS) {
    const v = answers[item.id];
    scores[item.facet] = v !== null && v !== undefined ? Number(v) : 0;
  }
  return scores;
}

function topMechanisms(scores: Record<string, number>, n = 3): Array<{ facet: string; score: number }> {
  return Object.entries(scores)
    .map(([facet, score]) => ({ facet, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .filter((m) => m.score >= 3);
}

// ── Main scoring ───────────────────────────────────────────────────────────

export function scoreBti(
  mode: BtiMode,
  phase1Answers: BtiAnswers,
  phase2Answers: BtiAnswers,
  phase3Answers: BtiAnswers,
  phase4Ratings: BtiDomainRating[],
): BtiResult {
  const phase1: Phase1Scores = {
    category:   scoreDimension('category',   phase1Answers),
    relational: scoreDimension('relational', phase1Answers),
    exchange:   scoreDimension('exchange',   phase1Answers),
    autonomous: scoreDimension('autonomous', phase1Answers),
  };

  let phase2_all: Record<string, number> | null = null;
  let phase2_top: Array<{ facet: string; score: number }> | null = null;
  if (mode === 'complete' && Object.keys(phase2Answers).length > 0) {
    phase2_all = scoreMechanisms(phase2Answers);
    phase2_top = topMechanisms(phase2_all);
  }

  const phase3: BtiAnswers | null =
    mode === 'complete' && Object.keys(phase3Answers).length > 0
      ? { ...phase3Answers }
      : null;

  const phase4: BtiDomainRating[] | null =
    phase4Ratings.length > 0 ? [...phase4Ratings] : null;

  return {
    mode,
    phase1,
    phase2_top,
    phase2_all,
    phase3_answers: phase3,
    phase4,
    engine_version: BTI_ENGINE_VERSION,
  };
}

// ── Dimension + motif framing ───────────────────────────────────────────────

const DIM_META: Record<Dimension, { label: string; motifLabel: string; gift: string; cost: string }> = {
  category: {
    label: 'Category',
    motifLabel: 'Fused',
    gift: 'deep group identity, togetherness, and a felt sense of shared self — belonging to something larger than yourself',
    cost: 'the individual self can get lost in the group\'s needs; separation, divergence, or distance can feel threatening',
  },
  relational: {
    label: 'Relational',
    motifLabel: 'Communal',
    gift: 'connection where the self stays intact — no merging, no performing required; being known rather than performed',
    cost: 'these bonds are rarer and slower to form; they can\'t be rushed or manufactured',
  },
  exchange: {
    label: 'Exchange',
    motifLabel: 'Transactional',
    gift: 'clarity, reliability, and a strong ethic of contribution; belonging based on what\'s real and reciprocal',
    cost: 'belonging feels conditional on performance; the work of staying useful can be exhausting',
  },
  autonomous: {
    label: 'Autonomous',
    motifLabel: 'Autonomous',
    gift: 'freedom and a clear sense of self independent of group membership — connection chosen, not required; steadiness',
    cost: 'can tip toward isolation; others may read selectivity as indifference or distance',
  },
};

export function getDimLabel(dim: string): string {
  return DIM_META[dim as Dimension]?.label ?? dim;
}

export function getMotifLabel(dim: Dimension): string {
  return DIM_META[dim].motifLabel;
}

export function getDimGift(dim: Dimension): string {
  return DIM_META[dim as Dimension]?.gift ?? '';
}

// ── Motif derivation ────────────────────────────────────────────────────────

export interface BtiMotif {
  dimension: Dimension;
  motifLabel: string;
  strength: 'strong' | 'leans';
  score: number;
}

export interface MotifDerivation {
  motifs: BtiMotif[];  // sorted descending by score, only those ≥ 0.60
  fallback: boolean;   // true when nothing ≥ 0.60
  topDimension: Dimension;
}

export function deriveMotifs(phase1: Phase1Scores): MotifDerivation {
  const sorted = [...DIMENSIONS].sort((a, b) => phase1[b] - phase1[a]);
  const topDimension = sorted[0];
  const motifs: BtiMotif[] = sorted
    .filter((d) => phase1[d] >= 0.60)
    .map((d) => ({
      dimension: d,
      motifLabel: DIM_META[d].motifLabel,
      strength: (phase1[d] >= 0.80 ? 'strong' : 'leans') as 'strong' | 'leans',
      score: phase1[d],
    }));
  return { motifs, fallback: motifs.length === 0, topDimension };
}

// ── Blend notes for co-occurring motif pairs ────────────────────────────────

const BLEND_NOTES: Record<string, string> = {
  'category_relational':
    'Both patterns centre close belonging — through shared identity and through care for the specific people in the group. The warmth is consistent; the question is which feels most stable.',
  'category_exchange':
    'Belonging through identity runs alongside belonging through contribution — the group matters deeply, but acceptance in it may still feel conditional on performance.',
  'category_autonomous':
    'Strong identity belonging alongside high self-determination creates a real tension — needing the group while also needing room from it.',
  'relational_exchange':
    'You bond through genuine care and through contribution. Your Communal bonds offer rest from the performance the Exchange dimension asks of you.',
  'relational_autonomous':
    'Rare, genuine bonds and deliberate connection make a coherent pair — depth without merger, chosen presence without obligation.',
  'exchange_autonomous':
    'Both patterns reflect a kind of self-management in relationship — one through contribution, one through choice. Connection is something you navigate rather than something that engulfs you.',
};

export function getBlendNote(dim1: Dimension, dim2: Dimension): string | undefined {
  const key = [dim1, dim2].sort().join('_');
  return BLEND_NOTES[key];
}

// ── Dimension summary line (for bounded summary) ────────────────────────────

function describeDimLine(dim: Dimension, score: number): string {
  const meta = DIM_META[dim];
  const pct = Math.round(score * 100);
  if (score >= 0.80) {
    return `${meta.label} (${pct}%, strong lean — ${meta.motifLabel}): ${meta.gift}. On the other side: ${meta.cost}.`;
  }
  if (score >= 0.60) {
    return `${meta.label} (${pct}%, lean — ${meta.motifLabel}): ${meta.gift}. On the other side: ${meta.cost}.`;
  }
  if (score >= 0.40) {
    return `${meta.label} (${pct}%): present but not dominant.`;
  }
  return `${meta.label} (${pct}%): less active for you right now.`;
}

// ── Facet labels ────────────────────────────────────────────────────────────

const FACET_LABELS: Record<string, string> = {
  emotional_disclosure: 'Emotional disclosure & processing',
  collaborative_activity: 'Collaborative activity',
  intellectual_exchange: 'Intellectual exchange',
  physical_presence: 'Physical presence & co-regulation',
  playful_interaction: 'Playful interaction',
  ritual_routine: 'Ritual & routine',
  mutual_support: 'Mutual support during hardship',
  aesthetic_resonance: 'Aesthetic resonance',
  narrative_cocreation: 'Narrative co-creation',
  physical_synchrony: 'Physical synchrony & movement',
  digital_connection: 'Digital connection',
  spiritual_alignment: 'Spiritual alignment',
};

export function getFacetLabel(facet: string): string {
  return FACET_LABELS[facet] ?? facet;
}

// ── Capacity description ────────────────────────────────────────────────────

function describeCapacity(phase3Answers: BtiAnswers): string {
  const s = (id: string) => phase3Answers[id] ?? 3;
  const parts: string[] = [];

  // Bandwidth
  const broadBandwidth = s('BTI-CAP-55');
  const focusedFew = s('BTI-CAP-56');
  const deepEmotional = s('BTI-CAP-57');
  const lowIntensity = s('BTI-CAP-58');
  const manyLoose = s('BTI-CAP-59');

  if (focusedFew >= 4) {
    parts.push('you tend toward depth over breadth — a few close connections rather than many lighter ones');
  } else if (broadBandwidth >= 4 || manyLoose >= 4) {
    parts.push('you tend toward breadth — comfortable holding many connections at once');
  }
  if (deepEmotional >= 4 && lowIntensity <= 2) {
    parts.push('you can go emotionally deep without burning out');
  } else if (lowIntensity >= 4) {
    parts.push('you tend to prefer lower-intensity connections; high emotional processing drains you quickly');
  }

  // Dyadic vs group
  const dyadic = s('BTI-CAP-60');
  const group = s('BTI-CAP-61');
  const flexible = s('BTI-CAP-62');
  if (dyadic >= 4 && group <= 2) {
    parts.push('you strongly prefer one-on-one interaction over group settings');
  } else if (group >= 4 && dyadic <= 2) {
    parts.push('you come alive in group settings; one-on-one can feel too intense');
  } else if (flexible >= 4) {
    parts.push('you move comfortably between one-on-one and group contexts');
  }

  // Recovery
  const needsRecovery = s('BTI-CAP-63');
  const energized = s('BTI-CAP-64');
  if (needsRecovery >= 4 && energized <= 2) {
    parts.push('you tend to need substantial alone time to recover after social interaction');
  } else if (energized >= 4 && needsRecovery <= 2) {
    parts.push('connection energises rather than depletes you; you can socialize across many days without needing recovery');
  }

  if (!parts.length) return 'Your capacity picture is mixed — context-dependent rather than clearly one way.';
  return parts.map((p, i) => (i === 0 ? p.charAt(0).toUpperCase() + p.slice(1) : p)).join('; ') + '.';
}

// ── Bounded summary (deterministic) ────────────────────────────────────────

export function btiBoundedSummary(result: BtiResult): string {
  const lines: string[] = [];

  lines.push(
    'This is your Beyond Tribes (BTI) reflection — four dimensions of belonging, each measured independently. These are leanings and configurations, not a type or a verdict. No pattern is better than another.',
  );

  // Phase 1: four dimension readings
  const p1 = result.phase1;
  lines.push(
    '**Belonging dimensions:**\n' +
    describeDimLine('category',   p1.category)   + '\n' +
    describeDimLine('relational', p1.relational) + '\n' +
    describeDimLine('exchange',   p1.exchange)   + '\n' +
    describeDimLine('autonomous', p1.autonomous),
  );

  // Configuration layer
  const { motifs, fallback, topDimension } = deriveMotifs(p1);
  if (!fallback) {
    const motifStr = motifs
      .map((m) => `${m.motifLabel} (${m.strength}, ${Math.round(m.score * 100)}%)`)
      .join(' · ');
    lines.push(`**Configuration:** ${motifStr}.`);
    if (motifs.length === 2) {
      const blend = getBlendNote(motifs[0].dimension, motifs[1].dimension);
      if (blend) lines.push(blend);
    }
  } else {
    const topLabel = DIM_META[topDimension].label;
    lines.push(
      `No dimension reached the 0.60 threshold — your profile is balanced or contextual. Your closest lean is ${topLabel} (${Math.round(p1[topDimension] * 100)}%). A mixed profile is a valid and honest reading; it may mean your belonging style shifts with the relationship or setting.`,
    );
  }

  // Counter-reading
  lines.push(
    'Most people show more than one of these leanings — often in different relationships or life areas. What you see here is a snapshot, not a fixed identity.',
  );

  // Phase 2: bonding mechanisms (Complete only)
  if (result.phase2_top && result.phase2_top.length > 0) {
    const topNames = result.phase2_top.map((m) => getFacetLabel(m.facet)).join(', ');
    lines.push(
      `**How you bond** — your strongest channels appear to be: ${topNames}. These are descriptive of how connection tends to form for you, not prescriptions for how it should.`,
    );
  }

  // Phase 3: capacity (Complete only)
  if (result.phase3_answers && Object.keys(result.phase3_answers).length > 0) {
    const cap = describeCapacity(result.phase3_answers);
    lines.push(`**Relational capacity** — ${cap} These are tendencies to notice, not limits you have to accept.`);
  }

  // Phase 4: domain notes — 2×2 quadrant reads (high=≥4, low=≤2; 3 = no read by design)
  if (result.phase4 && result.phase4.length > 0) {
    const domainLines: string[] = [];
    for (const d of result.phase4) {
      const highN = d.nourishing >= 4;
      const lowN  = d.nourishing <= 2;
      const highC = d.constraining >= 4;
      const lowC  = d.constraining <= 2;
      if (highN && highC) {
        domainLines.push(`${d.domain}: belonging here is both nourishing and constraining — a bond with real gifts and real costs running at the same time.`);
      } else if (highN && lowC) {
        domainLines.push(`${d.domain}: belonging here feels sustaining with little sense of constraint — connection that doesn't seem to cost you much.`);
      } else if (lowN && highC) {
        domainLines.push(`${d.domain}: this area feels more constraining than nourishing right now — worth sitting with, not necessarily a problem to fix.`);
      } else if (lowN && lowC) {
        domainLines.push(`${d.domain}: belonging here feels relatively low-intensity — neither pulling strongly toward connection nor away from it.`);
      }
      // If either rating is 3 (neutral), no quadrant assigned — stays soft/descriptive
    }
    if (domainLines.length > 0) {
      lines.push('**Belonging across your life:**\n' + domainLines.join('\n'));
    }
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

const DIM_COST_PROBES: Record<Dimension, string> = {
  category:
    "Deep group identity and shared self scored strongly for you — the gift side. On the cost side: are there moments when the group's needs pull against who you are as an individual?",
  relational:
    "Connection where the self stays intact — no merging, no performing required — scored strongly. Those bonds take longer to form. Do you find yourself often ahead of others in readiness for that kind of depth?",
  exchange:
    "A strong ethic of contribution and reciprocity came through. When does belonging-through-exchange feel tiring rather than satisfying?",
  autonomous:
    "Freedom and a clear sense of self independent of groups came through strongly. On the cost side: does the pull toward isolation read as a real pattern in your life, or more theoretical?",
};

function leadingDimension(r: BtiResult): Dimension {
  return DIMENSIONS.reduce((a, b) => (r.phase1[a] >= r.phase1[b] ? a : b));
}

interface BtiFollowupRule {
  priority: number;
  id: string;
  question: string | ((r: BtiResult) => string);
  reason: string;
  when(r: BtiResult): boolean;
}

const BTI_FOLLOWUP_TABLE: BtiFollowupRule[] = [
  {
    priority: 1,
    id: 'BTI_domain_constraint',
    question: (r) => {
      const d = r.phase4?.find((x) => x.constraining >= 4 && x.nourishing <= 2);
      return d
        ? `In "${d.domain}", belonging feels more constraining than nourishing right now. Is that a new state, or has it felt that way for a while?`
        : "Something from the areas you rated that you'd want to sit with?";
    },
    reason: 'high constraining + low nourishing in a named domain — tension worth naming',
    when: (r) => (r.phase4 ?? []).some((d) => d.constraining >= 4 && d.nourishing <= 2),
  },
  {
    priority: 2,
    id: 'BTI_dominant_cost',
    question: (r) => DIM_COST_PROBES[leadingDimension(r)],
    reason: 'dominant dimension ≥ 0.7 — probe the cost side of the leading dimension',
    when: (r) =>
      Math.max(r.phase1.category, r.phase1.relational, r.phase1.exchange, r.phase1.autonomous) >= 0.7,
  },
  {
    priority: 2,
    id: 'BTI_split',
    question: (r) => {
      const sorted = [...DIMENSIONS].sort((a, b) => r.phase1[b] - r.phase1[a]);
      return `Your scores show ${getDimLabel(sorted[0])} and ${getDimLabel(sorted[1])} sitting close together. Do they tend to show up in different relationships, or pull against each other in the same ones?`;
    },
    reason: 'two dimensions nearly equal at high level — may reflect different relational contexts',
    when: (r) => {
      const sorted = [...DIMENSIONS].sort((a, b) => r.phase1[b] - r.phase1[a]);
      return (
        r.phase1[sorted[0]] >= 0.52 &&
        r.phase1[sorted[1]] >= 0.52 &&
        r.phase1[sorted[0]] - r.phase1[sorted[1]] <= 0.15
      );
    },
  },
  {
    priority: 3,
    id: 'BTI_no_mechanism',
    question: "None of your bonding channels scored strongly. Is that because you bond through multiple channels roughly equally, or because connection itself feels uncertain right now?",
    reason: 'phase2 completed but no mechanism ≥ threshold — distributed or uncertain',
    when: (r) => r.phase2_top !== null && r.phase2_top.length === 0,
  },
  {
    priority: 3,
    id: 'BTI_recovery',
    question: "You need substantial time alone to recover after social interaction. How does that shape the kinds of connection you can sustain?",
    reason: 'high BTI-CAP-63 — relational bandwidth shaped by recovery need',
    when: (r) => r.phase3_answers !== null && (r.phase3_answers['BTI-CAP-63'] ?? 0) >= 4,
  },
  {
    priority: 4,
    id: 'BTI_all_low',
    question: "No clear dominant belonging dimension emerged from your scores. Does your belonging style shift a lot depending on the relationship or context?",
    reason: 'no dimension ≥ 0.45 — undifferentiated or highly contextual pattern',
    when: (r) =>
      Math.max(r.phase1.category, r.phase1.relational, r.phase1.exchange, r.phase1.autonomous) < 0.45,
  },
  {
    priority: 5,
    id: 'BTI_open',
    question: "Something from what you've just seen that surprised you, or that you want to think about more?",
    reason: 'fallback',
    when: () => true,
  },
];

export function selectFollowups(result: BtiResult): Followup[] {
  const cands = BTI_FOLLOWUP_TABLE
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
  'Weak Big Five overlap. Belonging dimensions are social-behavioural constructs shaped by relational history and culture; they are not strong analogues of any Big Five factor. High Agreeableness may weakly correlate with Fused/Category or Communal/Relational configurations; Extraversion may track relational-breadth capacity. These overlaps are modest and should not be assumed.';

export const WS_RELATIONSHIP =
  'BTI maps the relational substrate of the self — the structures through which identity is socially grounded. It answers: in which relational forms do you belong, how deeply, and on what terms? In the Whole Self model, belonging shapes which other selves get permission to exist in different relationships.';
