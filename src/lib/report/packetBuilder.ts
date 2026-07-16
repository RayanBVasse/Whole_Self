/**
 * Deterministic findings-packet builder for the Whole Self report.
 *
 * Pulls all five module sessions from Supabase (user-scoped, RLS applies),
 * validates they are all `reflected`, extracts scores + free-text, and
 * assembles the FindingsPacket contract defined in Report_FindingsPacket_Schema_v0.1.md.
 *
 * Phase A: deterministic only (no LLM). Channel-2 cross-checks not yet available;
 * all cross-checks here are "report-level" (self-report × self-report patterns).
 */

import type { SupabaseClient } from '@supabase/supabase-js';

export const REPORT_ENGINE_VERSION = '1.0.0-phaseA';

// ── Quote shape ──────────────────────────────────────────────────────────────

export interface Quote {
  text: string;
  module: 'STI' | 'PRI' | 'PFI' | 'CCI' | 'BTI';
  facet?: string;
  /** reflective = a reading of the person; meta_question = a question the user
   *  ASKED (ends with '?') — surfaced as "a question you carried in", never a reading. */
  kind?: 'reflective' | 'meta_question';
}

// ── Per-module mini-reflection block (v2 report — lens sections pull from this) ─

export interface WithinModuleTension {
  pattern: string;
  question: string;
  /** declarative "that ___" clause for the report's synthesis Big-Five tie
   *  (v2 BigFive-Woven handoff) — fixed per tension type, not personalized. */
  synthesis_clause: string;
}

export interface MiniReflection {
  /** the module's saved single label/reading where one exists ('' if none) */
  band: string;
  /** the module's own saved summary prose (bounded_summary) */
  mini_summary: string;
  /** quotes routed to THIS lens (may originate in another module); facet + kind set */
  tagged_quotes: Quote[];
  /** deterministic; surfaced as a question, never a verdict */
  within_module_tension: WithinModuleTension | null;
}

// ── Cross-check shape ────────────────────────────────────────────────────────

export interface CrossCheck {
  module: string;
  facet: string;
  type: 'report-level' | 'formal';
  pattern: string;
  question: string;
}

// ── Module data shapes (strict subset of what's stored) ──────────────────────

export interface StiData {
  composite: number;
  band: string;
  quotes: Quote[];
}

export interface PriData {
  richness: number;
  curiosity: number;
  reflection: number;
  narrative_identity: number;
  composite: number;
  richness_band: string;
  curiosity_band: string;
  reflection_band: string;
  narrative_band: string;
  reflection_subdims: { self_reflection: number; insight: number } | null;
  quotes: Quote[];
}

export interface PfiData {
  facets: Record<string, number>;
  quotes: Quote[];
}

export interface CciData {
  gate: 'yes' | 'no';
  section1: Record<string, number>;
  section2: Record<string, number> | null;
  quotes: Quote[];
}

export interface BtiData {
  dimension_ratios: { category: number; relational: number; exchange: number; autonomous: number };
  dominant_motif: string;
  dominant_ratio: number;
  quotes: Quote[];
}

// ── Packet ───────────────────────────────────────────────────────────────────

export interface FindingsPacket {
  user_id: string;
  generated_at: string;
  engine_version: string;
  modules: {
    sti: StiData;
    pri: PriData;
    pfi: PfiData;
    cci: CciData;
    bti: BtiData;
  };
  /** v2: each lens section composes from its own module's block. */
  mini_reflections: {
    sti: MiniReflection;
    pri: MiniReflection;
    pfi: MiniReflection;
    cci: MiniReflection;
    bti: MiniReflection;
  };
  wall3: {
    self_reflection: number;
    insight: number;
    fired: boolean;
  };
  cross_checks: CrossCheck[];
  all_quotes: Quote[];
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function extractUserQuotes(
  chat: Array<{ role: string; text: string }> | null,
  module: Quote['module'],
): Quote[] {
  if (!chat) return [];
  return chat
    .filter((t) => t.role === 'user' && t.text.trim().length > 20)
    .map((t) => ({ text: t.text.trim(), module }));
}

const BTI_MOTIF_LABELS: Record<string, string> = {
  category: 'Fused',
  relational: 'Communal',
  exchange: 'Transactional',
  autonomous: 'Autonomous',
};

function btiDominant(ratios: BtiData['dimension_ratios']): { motif: string; ratio: number } {
  const entries = Object.entries(ratios) as [keyof typeof ratios, number][];
  const top = entries.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { motif: BTI_MOTIF_LABELS[top[0]] ?? top[0], ratio: top[1] };
}

// ── Quote enrichment: facet routing (keyword) + kind (question detection) ─────
// Free-chat quotes carry no facet at capture time, so we route each to the lens
// it best illuminates by keyword overlap (author-curated, conservative, tunable).
// A quote may route to a lens other than the module it was captured in — e.g.
// an "outsider" line captured during Solitude routes to Belonging.

const FACET_KEYWORDS: Record<string, string[]> = {
  solitude: ['alone', 'solitude', 'by myself', 'on my own', 'quiet', 'retreat', 'withdraw', 'time to myself', 'being alone', 'lonely', 'loneliness'],
  curiosity: ['curious', 'curiosity', 'wonder', 'wondered', 'explore', 'fascinated', 'interested in', 'why does', 'how does'],
  richness: ['variety', 'vivid', 'imagine', 'imagination', 'novel', 'new experience', 'perspective', 'depth', 'meaningful life'],
  reflection: ['reflect', 'realize', 'realized', 'realise', 'realised', 'understand', 'insight', 'introspect', 'look inward', 'make sense of'],
  narrative_identity: ['my story', 'my life', 'journey', 'chapter', 'looking back', 'turning point', 'growing up', 'over the years', 'resilient'],
  persona: ['mask', 'pretend', 'authentic', 'be myself', 'adapt', 'different person', 'roles', 'fit in', 'perform', 'who i really am', 'in every room'],
  belonging: ['belong', 'group', 'community', 'outsider', 'misfit', 'dismissed', 'accepted', 'rejected', 'excluded', 'left out', 'tribe', 'my own terms', "didn't fit", 'not let in'],
  culture: ['culture', 'cultural', 'heritage', 'language', 'country', 'immigrant', 'foreign', 'between worlds', 'home country', 'abroad', 'my roots', 'where i grew up'],
};

/** Which lens/module a routed facet belongs to. */
const FACET_TO_MODULE: Record<string, Quote['module']> = {
  solitude: 'STI',
  curiosity: 'PRI', richness: 'PRI', reflection: 'PRI', narrative_identity: 'PRI',
  persona: 'PFI',
  belonging: 'BTI',
  culture: 'CCI',
};

function routeFacet(text: string): string | undefined {
  const low = ` ${text.toLowerCase()} `;
  let bestFacet: string | undefined;
  let bestScore = 0;
  for (const [facet, kws] of Object.entries(FACET_KEYWORDS)) {
    let score = 0;
    for (const kw of kws) if (low.includes(kw)) score++;
    if (score > bestScore) { bestScore = score; bestFacet = facet; }
  }
  return bestFacet;
}

/** Author-approved rule: a captured turn that ends with '?' is a question the
 *  user asked → meta_question; everything else is a reflective statement. */
function quoteKind(text: string): 'reflective' | 'meta_question' {
  return text.trim().endsWith('?') ? 'meta_question' : 'reflective';
}

/** Assign kind + a routed facet (only where one isn't already set, e.g. McAdams). */
function enrichQuote(q: Quote): Quote {
  return { ...q, kind: q.kind ?? quoteKind(q.text), facet: q.facet ?? routeFacet(q.text) };
}

/** The module a quote is grouped under for v2 lens sections: its routed facet's
 *  lens, falling back to the module it was captured in. */
function routedModule(q: Quote): Quote['module'] {
  return (q.facet && FACET_TO_MODULE[q.facet]) || q.module;
}

// ── Exclusion / imposition markers (STI + BTI within-module tensions) ─────────
// The user's own words carrying a history of being kept out — scanned across the
// whole narrative (exclusion surfacing in one module informs another's tension).
const EXCLUSION_MARKERS = [
  'outsider', 'misfit', 'dismissed', 'rejected', 'excluded', 'exclusion',
  'left out', "didn't belong", 'did not belong', "didn't fit", 'did not fit',
  'not accepted', 'not let in', 'pushed out', 'shut out', 'cast out',
  'discriminat', 'ostraci', 'alienat', 'unwanted', 'not welcome',
];

function hasExclusionMarkers(texts: string[]): boolean {
  const blob = texts.join(' ').toLowerCase();
  return EXCLUSION_MARKERS.some((m) => blob.includes(m));
}

// ── Within-module tension detectors (deterministic; surfaced as questions) ────

function pfiTension(facets: Record<string, number>): WithinModuleTension | null {
  const cc = facets['cross_context_consistency'] ?? 0;
  const fa = facets['felt_alignment'] ?? 0;
  if (cc >= 0.75 && fa <= 0.4) {
    return {
      pattern: 'Same in every room, yet rarely fully yourself',
      question: 'Where does the steady, un-performing version of you cost you something — and where does it protect you?',
      synthesis_clause: 'your consistency lives alongside rarely feeling fully yourself',
    };
  }
  return null;
}

function stiTension(compositeRaw: number, narrative: string[]): WithinModuleTension | null {
  const comp = compositeRaw > 1 ? compositeRaw / 50 : compositeRaw;
  if (comp >= 0.7 && hasExclusionMarkers(narrative)) {
    return {
      pattern: 'Solitude reads high and chosen, yet the narrative carries exclusion',
      question: 'How much of your ease alone is chosen, and how much was forged by not being let in?',
      synthesis_clause: 'your solitude reads as autonomy rather than aversion',
    };
  }
  return null;
}

function btiTension(autonomous: number, narrative: string[]): WithinModuleTension | null {
  if (autonomous >= 0.75 && hasExclusionMarkers(narrative)) {
    return {
      pattern: 'Autonomy-preserving belonging alongside a history of exclusion',
      question: 'Is autonomy here a stance you value — or the belonging you built when the other kinds were not safe? Both can be true; which feels truer?',
      synthesis_clause: 'your independence was as much forged as chosen',
    };
  }
  return null;
}

// ── Wall-3 ───────────────────────────────────────────────────────────────────
// Thresholds from PRI engine.ts (§B safety spec), 0–1 scale:
//   High self-reflection + low insight: ≥0.75 / ≤0.375
//   Gap: self_reflection − insight ≥ 0.375

function checkWall3(subdims: PriData['reflection_subdims']): FindingsPacket['wall3'] {
  const sr = subdims?.self_reflection ?? 0;
  const ins = subdims?.insight ?? 0;
  const fired =
    (sr >= 0.75 && ins <= 0.375) ||
    (sr - ins >= 0.375);
  return { self_reflection: sr, insight: ins, fired };
}

// ── Cross-checks (report-level, Phase A) ─────────────────────────────────────

function buildCrossChecks(
  pri: PriData,
  pfi: PfiData,
  cci: CciData,
  bti: BtiData,
): CrossCheck[] {
  const checks: CrossCheck[] = [];

  // PRI — reflection vs insight (report-level if not Wall-3-level)
  const sr = pri.reflection_subdims?.self_reflection ?? 0;
  const ins = pri.reflection_subdims?.insight ?? 0;
  if (sr - ins >= 0.2 && !(sr >= 0.75 && ins <= 0.375)) {
    checks.push({
      module: 'PRI',
      facet: 'self_reflection_insight',
      type: 'report-level',
      pattern: 'More self-reflection than self-understanding',
      question:
        'Your reading reflects more turning-inward than settling on what things mean — which feels more familiar lately: the circling, or the clarity?',
    });
  }

  // PFI — high self-monitoring, low felt alignment
  const sm = pfi.facets['self_monitoring'] ?? 0;
  const fa = pfi.facets['felt_alignment'] ?? 0;
  if (sm >= 0.65 && fa <= 0.45) {
    checks.push({
      module: 'PFI',
      facet: 'self_monitoring_vs_felt_alignment',
      type: 'report-level',
      pattern: 'High adaptation, lower felt-self sense',
      question:
        'You read and adapt to rooms readily — and your sense of being yourself tends to rise where that managing falls away. What are the rooms where it falls away?',
    });
  }

  // CCI — high frame-switching, low bicultural integration (multicultural only)
  if (cci.gate === 'yes' && cci.section2) {
    const bi = cci.section2['bicultural_integration'] ?? 0;
    const fs = cci.section2['frame_switching'] ?? 0;
    if (fs >= 0.6 && bi <= 0.4) {
      checks.push({
        module: 'CCI',
        facet: 'integration_vs_switching',
        type: 'report-level',
        pattern: 'Frame-switching without full integration',
        question:
          'You navigate across cultural frames more readily than you blend them — is that a preference, or more a circumstance of how the frames sit?',
      });
    }
  }

  // BTI — exchange dominance
  const exRatio = bti.dimension_ratios.exchange;
  const others = [
    bti.dimension_ratios.category,
    bti.dimension_ratios.relational,
    bti.dimension_ratios.autonomous,
  ];
  const otherMax = Math.max(...others);
  if (exRatio >= 0.65 && exRatio - otherMax >= 0.15) {
    checks.push({
      module: 'BTI',
      facet: 'exchange_dominance',
      type: 'report-level',
      pattern: 'Transactional belonging as the clearest mode',
      question:
        `Your clearest belonging is the kind you are aware of earning — what would belonging that didn't need to be earned look like?`,
    });
  }

  return checks;
}

// ── Main builder ─────────────────────────────────────────────────────────────

export class NotReflectedError extends Error {
  constructor(public modules: string[]) {
    super(`Not all modules reflected: ${modules.join(', ')}`);
    this.name = 'NotReflectedError';
  }
}

export async function buildPacket(
  db: SupabaseClient,
  userId: string,
): Promise<FindingsPacket> {
  const [stiRes, priRes, pfiRes, cciRes, btiRes] = await Promise.all([
    db
      .from('sti_sessions')
      .select('status, composite, band, followup_answers, pre_report_chat, bounded_summary')
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('pri_sessions')
      .select(
        'status, richness, curiosity, reflection, narrative_identity, composite, richness_band, curiosity_band, reflection_band, narrative_band, reflection_subdims, mcadams_answers, reflection_narrative, bounded_summary, pre_report_chat',
      )
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('pfi_sessions')
      .select('status, phase1_facets, contexts, pre_report_chat, bounded_summary')
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('cci_sessions')
      .select('status, gate_answer, section1_facets, section2_facets, pre_report_chat, bounded_summary')
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('bti_sessions')
      .select('status, phase1_scores, session_facts, pre_report_chat, bounded_summary')
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const notReflected: string[] = [];
  if (!stiRes.data) notReflected.push('STI');
  if (!priRes.data) notReflected.push('PRI');
  if (!pfiRes.data) notReflected.push('PFI');
  if (!cciRes.data) notReflected.push('CCI');
  if (!btiRes.data) notReflected.push('BTI');
  if (notReflected.length) throw new NotReflectedError(notReflected);

  const stiRow = stiRes.data!;
  const priRow = priRes.data!;
  const pfiRow = pfiRes.data!;
  const cciRow = cciRes.data!;
  const btiRow = btiRes.data!;

  // Build module data
  const stiQuotes = [
    ...extractUserQuotes(stiRow.pre_report_chat as Array<{role:string;text:string}>|null, 'STI'),
    ...(Array.isArray(stiRow.followup_answers)
      ? (stiRow.followup_answers as string[])
          .filter((t) => t.trim().length > 20)
          .map((t) => ({ text: t.trim(), module: 'STI' as const }))
      : []),
  ];

  const sti: StiData = {
    composite: Number(stiRow.composite ?? 0),
    band: String(stiRow.band ?? 'unknown'),
    quotes: stiQuotes.map(enrichQuote),
  };

  const priSubdims = priRow.reflection_subdims as
    | { self_reflection: number; insight: number }
    | null
    | undefined;

  const pri: PriData = {
    richness: Number(priRow.richness ?? 0),
    curiosity: Number(priRow.curiosity ?? 0),
    reflection: Number(priRow.reflection ?? 0),
    narrative_identity: Number(priRow.narrative_identity ?? 0),
    composite: Number(priRow.composite ?? 0),
    richness_band: String(priRow.richness_band ?? ''),
    curiosity_band: String(priRow.curiosity_band ?? ''),
    reflection_band: String(priRow.reflection_band ?? ''),
    narrative_band: String(priRow.narrative_band ?? ''),
    reflection_subdims: priSubdims ?? null,
    quotes: extractUserQuotes(
      priRow.pre_report_chat as Array<{role:string;text:string}>|null,
      'PRI',
    ),
  };

  // Include McAdams free-text as quotes if available (life-story → narrative identity)
  const mcadams = priRow.mcadams_answers as Record<string, string> | null;
  if (mcadams) {
    for (const [key, text] of Object.entries(mcadams)) {
      if (typeof text === 'string' && text.trim().length > 20) {
        pri.quotes.push({ text: text.trim(), module: 'PRI', facet: key });
      }
    }
  }
  // Enrich all PRI quotes (chat + McAdams) with kind + routed facet.
  pri.quotes = pri.quotes.map(enrichQuote);

  const pfi: PfiData = {
    facets: (pfiRow.phase1_facets as Record<string, number>) ?? {},
    quotes: extractUserQuotes(
      pfiRow.pre_report_chat as Array<{role:string;text:string}>|null,
      'PFI',
    ).map(enrichQuote),
  };

  const cciS1 = (cciRow.section1_facets as Record<string, number>) ?? {};
  const cciS2 = (cciRow.section2_facets as Record<string, number> | null) ?? null;
  const cci: CciData = {
    gate: cciRow.gate_answer === 'yes' ? 'yes' : 'no',
    section1: cciS1,
    section2: cciS2,
    quotes: extractUserQuotes(
      cciRow.pre_report_chat as Array<{role:string;text:string}>|null,
      'CCI',
    ).map(enrichQuote),
  };

  const btiPhase1 = (btiRow.phase1_scores as { category:number; relational:number; exchange:number; autonomous:number }) ?? {
    category: 0, relational: 0, exchange: 0, autonomous: 0,
  };
  const { motif: dominantMotif, ratio: dominantRatio } = btiDominant(btiPhase1);
  const bti: BtiData = {
    dimension_ratios: btiPhase1,
    dominant_motif: dominantMotif,
    dominant_ratio: dominantRatio,
    quotes: extractUserQuotes(
      btiRow.pre_report_chat as Array<{role:string;text:string}>|null,
      'BTI',
    ).map(enrichQuote),
  };

  // Wall-3
  const wall3 = checkWall3(pri.reflection_subdims);

  // Cross-checks
  const cross_checks = buildCrossChecks(pri, pfi, cci, bti);

  // All quotes, pooled (enriched with facet + kind) — synthesis anchor.
  const all_quotes: Quote[] = [
    ...sti.quotes,
    ...pri.quotes,
    ...pfi.quotes,
    ...cci.quotes,
    ...bti.quotes,
  ];

  // v2 mini-reflection blocks: regroup the enriched pool by the lens each quote
  // illuminates (routed facet), so a lens can pull its own strongest material.
  const allQuoteTexts = all_quotes.map((q) => q.text);
  const quotesFor = (m: Quote['module']) => all_quotes.filter((q) => routedModule(q) === m);

  const mini_reflections: FindingsPacket['mini_reflections'] = {
    sti: {
      band: sti.band,
      mini_summary: String(stiRow.bounded_summary ?? ''),
      tagged_quotes: quotesFor('STI'),
      within_module_tension: stiTension(sti.composite, allQuoteTexts),
    },
    pri: {
      band: '',
      mini_summary: String(priRow.bounded_summary ?? priRow.reflection_narrative ?? ''),
      tagged_quotes: quotesFor('PRI'),
      within_module_tension: null,
    },
    pfi: {
      band: '',
      mini_summary: String(pfiRow.bounded_summary ?? ''),
      tagged_quotes: quotesFor('PFI'),
      within_module_tension: pfiTension(pfi.facets),
    },
    cci: {
      band: '',
      mini_summary: String(cciRow.bounded_summary ?? ''),
      tagged_quotes: quotesFor('CCI'),
      within_module_tension: null,
    },
    bti: {
      band: bti.dominant_motif,
      mini_summary: String(btiRow.bounded_summary ?? ''),
      tagged_quotes: quotesFor('BTI'),
      within_module_tension: btiTension(bti.dimension_ratios.autonomous, allQuoteTexts),
    },
  };

  return {
    user_id: userId,
    generated_at: new Date().toISOString(),
    engine_version: REPORT_ENGINE_VERSION,
    modules: { sti, pri, pfi, cci, bti },
    mini_reflections,
    wall3,
    cross_checks,
    all_quotes,
  };
}
