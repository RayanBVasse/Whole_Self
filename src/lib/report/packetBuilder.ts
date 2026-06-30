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
      .select('status, composite, band, followup_answers, pre_report_chat')
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('pri_sessions')
      .select(
        'status, richness, curiosity, reflection, narrative_identity, composite, richness_band, curiosity_band, reflection_band, narrative_band, reflection_subdims, mcadams_answers, reflection_narrative, pre_report_chat',
      )
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('pfi_sessions')
      .select('status, phase1_facets, contexts, pre_report_chat')
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('cci_sessions')
      .select('status, gate_answer, section1_facets, section2_facets, pre_report_chat')
      .eq('user_id', userId)
      .eq('status', 'reflected')
      .order('last_active_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('bti_sessions')
      .select('status, phase1_scores, session_facts, pre_report_chat')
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
    quotes: stiQuotes,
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

  // Include McAdams free-text as quotes if available
  const mcadams = priRow.mcadams_answers as Record<string, string> | null;
  if (mcadams) {
    for (const [key, text] of Object.entries(mcadams)) {
      if (typeof text === 'string' && text.trim().length > 20) {
        pri.quotes.push({ text: text.trim(), module: 'PRI', facet: key });
      }
    }
  }

  const pfi: PfiData = {
    facets: (pfiRow.phase1_facets as Record<string, number>) ?? {},
    quotes: extractUserQuotes(
      pfiRow.pre_report_chat as Array<{role:string;text:string}>|null,
      'PFI',
    ),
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
    ),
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
    ),
  };

  // Wall-3
  const wall3 = checkWall3(pri.reflection_subdims);

  // Cross-checks
  const cross_checks = buildCrossChecks(pri, pfi, cci, bti);

  // All quotes, pooled (for synthesis anchor)
  const all_quotes: Quote[] = [
    ...sti.quotes,
    ...pri.quotes,
    ...pfi.quotes,
    ...cci.quotes,
    ...bti.quotes,
  ];

  return {
    user_id: userId,
    generated_at: new Date().toISOString(),
    engine_version: REPORT_ENGINE_VERSION,
    modules: { sti, pri, pfi, cci, bti },
    wall3,
    cross_checks,
    all_quotes,
  };
}
