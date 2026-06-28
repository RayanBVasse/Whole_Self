/**
 * CCI (Cross-Cultural Orientation) scoring engine — deterministic, no LLM.
 *
 * Item bank from cci_items.json. 42 original items across 2 sections;
 * one gate question (CCI-GATE, yes/no) determines whether Section 2 is active.
 *
 * Section 1 · Cultural Self-Orientation (24 items, universal)
 *   Facets: independent, interdependent, vertical_orientation, harmony_face
 *
 * Section 2 · Multicultural Navigation (18 items, gate=yes only)
 *   Facets: heritage_maintenance, host_engagement, bicultural_integration,
 *           frame_switching, belonging
 *
 * Report: per-facet normalised means (0–1) only.
 * NO composite, no national-culture placement, no "cultural competence" score.
 * Every output labelled an exploratory reflective lens.
 */

import rawBank from './cci_items.json';

// ── JSON types ──────────────────────────────────────────────────────────────

interface RawItem {
  id: string;
  facet: string;
  reverse: boolean;
  text: string;
}

interface RawProvenance {
  constructs: string;
  source: string;
  status: string;
  wording: string;
  claim_boundary: string;
}

interface RawSection {
  id: string;
  order: number;
  conditional: boolean;
  conditional_on?: string;
  title: string;
  intro: string;
  provenance: RawProvenance;
  curious: string;
  items: RawItem[];
}

interface RawGate {
  id: string;
  type: string;
  text: string;
  options: { yes: string; no: string };
  on_yes: string;
  on_no: string;
  skip_note: string;
}

interface RawBank {
  module: string;
  module_title: string;
  version: string;
  scale: { min: number; max: number; labels: Record<string, string> };
  item_count_universal: number;
  item_count_conditional: number;
  item_count_total_if_multicultural: number;
  wording_status: string;
  global_claim_boundary: string;
  disclaimer: string;
  intro: string;
  gate: RawGate;
  sections: RawSection[];
}

// ── Exported types ──────────────────────────────────────────────────────────

export type CciGateAnswer = 'yes' | 'no';

export interface CciItem {
  id: string;
  sectionId: string;
  facet: string;
  reverse: boolean;
  text: string;
}

// ── Load from JSON ──────────────────────────────────────────────────────────

const bank = rawBank as unknown as RawBank;

export const CCI_BANK = bank;
export const CCI_GATE = bank.gate;
export const CCI_SECTIONS: RawSection[] = [...bank.sections].sort((a, b) => a.order - b.order);
export const SCALE_LABELS: Record<string, string> = bank.scale.labels;
export const GLOBAL_CLAIM_BOUNDARY: string = bank.global_claim_boundary;
export const MODULE_INTRO: string = bank.intro;
export const DISCLAIMER: string = bank.disclaimer;

export const SEC_CULTURAL = 'cultural_self_orientation';
export const SEC_MULTICULTURAL = 'multicultural_navigation';

/** All items flattened (both sections), tagged with sectionId. */
const ALL_ITEMS_FLAT: CciItem[] = CCI_SECTIONS.flatMap((sec) =>
  sec.items.map((item) => ({
    id: item.id,
    sectionId: sec.id,
    facet: item.facet,
    reverse: item.reverse,
    text: item.text,
  })),
);

/** Items per section. */
export const SECTION_ITEMS: Record<string, CciItem[]> = Object.fromEntries(
  CCI_SECTIONS.map((sec) => [sec.id, ALL_ITEMS_FLAT.filter((i) => i.sectionId === sec.id)]),
);

/**
 * Resolve the active item list from the gate answer.
 * gate=yes → both sections (42 items); gate=no → Section 1 only (24 items).
 */
export function resolveItems(gate: CciGateAnswer): CciItem[] {
  if (gate === 'yes') return ALL_ITEMS_FLAT;
  return SECTION_ITEMS[SEC_CULTURAL];
}

/** Index of the first Section 2 item in the full list (= 24). */
export const SEC2_START_IDX = SECTION_ITEMS[SEC_CULTURAL].length;

// ── Scoring ─────────────────────────────────────────────────────────────────

export type CciAnswers = Record<string, number | null | undefined>;

export interface FacetScore {
  facet: string;
  normalized: number; // 0–1
  answered: number;
  total: number;
}

export type Section1FacetScores = {
  independent: number;
  interdependent: number;
  vertical_orientation: number;
  harmony_face: number;
};

export type Section2FacetScores = {
  heritage_maintenance: number;
  host_engagement: number;
  bicultural_integration: number;
  frame_switching: number;
  belonging: number;
};

export interface CciResult {
  gate_answer: CciGateAnswer;
  section1: Section1FacetScores;
  section2: Section2FacetScores | null;
  engine_version: string;
}

export const CCI_ENGINE_VERSION = '1.0.0';

function scoreFacet(items: CciItem[], facet: string, answers: CciAnswers): number {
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

export function scoreCci(gate: CciGateAnswer, answers: CciAnswers): CciResult {
  const s1Items = SECTION_ITEMS[SEC_CULTURAL];
  const section1: Section1FacetScores = {
    independent:         scoreFacet(s1Items, 'independent',         answers),
    interdependent:      scoreFacet(s1Items, 'interdependent',      answers),
    vertical_orientation: scoreFacet(s1Items, 'vertical_orientation', answers),
    harmony_face:        scoreFacet(s1Items, 'harmony_face',        answers),
  };

  let section2: Section2FacetScores | null = null;
  if (gate === 'yes') {
    const s2Items = SECTION_ITEMS[SEC_MULTICULTURAL];
    section2 = {
      heritage_maintenance:  scoreFacet(s2Items, 'heritage_maintenance',  answers),
      host_engagement:       scoreFacet(s2Items, 'host_engagement',       answers),
      bicultural_integration: scoreFacet(s2Items, 'bicultural_integration', answers),
      frame_switching:       scoreFacet(s2Items, 'frame_switching',       answers),
      belonging:             scoreFacet(s2Items, 'belonging',             answers),
    };
  }

  return { gate_answer: gate, section1, section2, engine_version: CCI_ENGINE_VERSION };
}

// ── Facet descriptions (for report — neutral, non-evaluative) ───────────────

const FACET_LABELS: Record<string, { label: string; desc: string }> = {
  independent:           { label: 'Independent self-construal', desc: 'how much you define yourself through personal traits and goals, distinct from groups' },
  interdependent:        { label: 'Interdependent self-construal', desc: 'how much you define yourself through your relationships, roles, and group membership' },
  vertical_orientation:  { label: 'Vertical orientation', desc: 'how much you orient toward hierarchy, rank, and deference to authority' },
  harmony_face:          { label: 'Harmony & face', desc: 'how much you prioritise indirect communication and protecting others\' dignity' },
  heritage_maintenance:  { label: 'Heritage maintenance', desc: 'how actively you keep the customs, language, and traditions of your heritage culture' },
  host_engagement:       { label: 'Host-culture engagement', desc: 'how much you participate in and take on the norms of the surrounding culture' },
  bicultural_integration: { label: 'Bicultural integration', desc: 'how blended and harmonious your cultural identities feel (vs in tension or compartmentalised)' },
  frame_switching:       { label: 'Frame-switching', desc: 'how naturally you shift between cultural styles depending on context' },
  belonging:             { label: 'Belonging', desc: 'your sense of having a cultural home' },
};

export function getFacetLabel(facet: string): string {
  return FACET_LABELS[facet]?.label ?? facet;
}

export function getFacetDesc(facet: string): string {
  return FACET_LABELS[facet]?.desc ?? '';
}

/** Bounded plain-language summary (LLM never sees scores). */
export function cciBoundedSummary(result: CciResult): string {
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const lines: string[] = [];

  const sec1 = CCI_SECTIONS.find((s) => s.id === SEC_CULTURAL)!;
  const sec2 = CCI_SECTIONS.find((s) => s.id === SEC_MULTICULTURAL)!;

  lines.push(
    'This is your Cross-Cultural Orientation (CCI) reflection — exploratory lenses on how culture shapes your sense of self, described separately, with no orientation judged better or worse than another.',
  );

  lines.push(`**Cultural Self-Orientation** — ${sec1.provenance.claim_boundary}:`);
  lines.push(
    `Independent self-construal: ${pct(result.section1.independent)} — ${getFacetDesc('independent')}. ` +
    `Interdependent self-construal: ${pct(result.section1.interdependent)} — ${getFacetDesc('interdependent')}. ` +
    `Vertical orientation: ${pct(result.section1.vertical_orientation)} — ${getFacetDesc('vertical_orientation')}. ` +
    `Harmony & face: ${pct(result.section1.harmony_face)} — ${getFacetDesc('harmony_face')}.`,
  );

  if (result.section2) {
    lines.push(`**Multicultural Navigation** — ${sec2.provenance.claim_boundary}:`);
    lines.push(
      `Heritage maintenance: ${pct(result.section2.heritage_maintenance)} — ${getFacetDesc('heritage_maintenance')}. ` +
      `Host-culture engagement: ${pct(result.section2.host_engagement)} — ${getFacetDesc('host_engagement')}. ` +
      `Bicultural integration: ${pct(result.section2.bicultural_integration)} — ${getFacetDesc('bicultural_integration')}. ` +
      `Frame-switching: ${pct(result.section2.frame_switching)} — ${getFacetDesc('frame_switching')}. ` +
      `Belonging: ${pct(result.section2.belonging)} — ${getFacetDesc('belonging')}.`,
    );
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

interface CciFollowupRule {
  priority: number;
  id: string;
  question: string | ((r: CciResult) => string);
  reason: string;
  when(r: CciResult): boolean;
}

const CCI_FOLLOWUP_TABLE: CciFollowupRule[] = [
  {
    priority: 1,
    id: 'CCI_no_home',
    question: "Your scores suggest belonging to a clear cultural home felt uncertain. Is that feeling tied to a particular period of your life, or more continuous?",
    reason: 'low belonging — uncertainty about cultural home worth exploring',
    when: (r) => r.section2 !== null && r.section2.belonging < 0.35,
  },
  {
    priority: 1,
    id: 'CCI_bic_tension',
    question: "Your multicultural scores suggest your cultural identities may feel more in tension than blended. When does that tension show up most clearly?",
    reason: 'low bicultural_integration — separation/assimilation rather than integration pattern',
    when: (r) => r.section2 !== null && r.section2.bicultural_integration < 0.35,
  },
  {
    priority: 2,
    id: 'CCI_hi_ind_lo_int',
    question: "You scored high on defining yourself as an individual, lower on group-based self-sense. Are there relationships or settings where the pull toward belonging surprises you?",
    reason: 'high independent / low interdependent — I-pole dominant',
    when: (r) => r.section1.independent >= 0.6 && r.section1.interdependent <= 0.35,
  },
  {
    priority: 2,
    id: 'CCI_hi_int_lo_ind',
    question: "Your sense of self is closely tied to your relationships and group membership. Are there moments when a more separate, individual 'you' feels missing or hard to locate?",
    reason: 'high interdependent / low independent — We-pole dominant',
    when: (r) => r.section1.interdependent >= 0.6 && r.section1.independent <= 0.35,
  },
  {
    priority: 3,
    id: 'CCI_harmony_vertical',
    question: "Both protecting harmony and respecting hierarchy show up strongly. When they pull in different directions — keeping the peace vs. following the chain — which tends to give?",
    reason: 'high harmony_face + high vertical_orientation — possible internal tension',
    when: (r) => r.section1.harmony_face >= 0.6 && r.section1.vertical_orientation >= 0.6,
  },
  {
    priority: 3,
    id: 'CCI_heritage_host_gap',
    question: "Heritage maintenance and host-culture engagement sit quite far apart in your scores. Does that gap feel like a deliberate balance, or a source of friction?",
    reason: 'wide heritage_maintenance / host_engagement asymmetry',
    when: (r) =>
      r.section2 !== null &&
      Math.abs(r.section2.heritage_maintenance - r.section2.host_engagement) >= 0.35,
  },
  {
    priority: 4,
    id: 'CCI_frame_low',
    question: "Shifting naturally between cultural styles — frame-switching — scored lower for you. Does moving between different cultural contexts take deliberate effort?",
    reason: 'low frame_switching — context-switching may be costly',
    when: (r) => r.section2 !== null && r.section2.frame_switching <= 0.35,
  },
  {
    priority: 5,
    id: 'CCI_open',
    question: "Something from those statements that surprised you, or rang especially true for your particular life?",
    reason: 'fallback',
    when: () => true,
  },
];

export function selectFollowups(result: CciResult): Followup[] {
  const cands = CCI_FOLLOWUP_TABLE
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
  'Weak Big Five overlap. Cross-cultural orientation is shaped primarily by cultural upbringing, migration, and social context — not personality trait variance. Openness to Experience may weakly correlate with integration strategies and frame-switching readiness. No other Big Five factor is meaningfully predictive of CCI dimensions.';

export const WS_RELATIONSHIP =
  'CCI situates the self in cultural context — revealing which features of a person\'s orientation are cultural rather than dispositional. In the Whole Self model, it is the context frame: the same inner life can express very differently depending on cultural wiring.';
