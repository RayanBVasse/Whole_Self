/**
 * PRI persistence adapter — saves intake progress + results to the `wsai`
 * Supabase schema (pri_sessions table, migration 003).
 *
 * Consent-first: nothing is written until profiles.consent_persist is true.
 * Error-tolerant: any failure marks adapter unavailable; room continues
 * ephemerally — saving must never block the intake.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PriAnswers, PriResult } from './engine';

export type PriSessionStatus = 'intake_in_progress' | 'intake_complete' | 'reflected';

export interface PriResumeRef {
  idx: number;
  answers: PriAnswers;
  /** Block letter we were in when the user paused (A–E or 'mcadams'). */
  block: 'A' | 'B' | 'C' | 'D' | 'E' | 'mcadams';
  /** McAdams answers collected so far (key → text). */
  mcadams: Record<string, string>;
  /** Section 3 reflection narrative, saved after Wall 1 clears. */
  reflection_narrative?: string;
  /** Pre-report bounded chat turns (user + selene alternating). */
  pre_report_chat?: Array<{ role: 'user' | 'selene'; text: string }>;
}

export interface PriSessionRow {
  id: string;
  status: PriSessionStatus;
  last_active_at: string;
  resume_ref: PriResumeRef | null;
  richness: number | null;
  curiosity: number | null;
  reflection: number | null;
  narrative_identity: number | null;
  composite: number | null;
  richness_band: string | null;
  curiosity_band: string | null;
  reflection_band: string | null;
  narrative_band: string | null;
  curiosity_subdims: Record<string, number> | null;
  reflection_subdims: Record<string, number> | null;
  arc_result: Record<string, unknown> | null;
  diverge_reflection: Record<string, unknown> | null;
  diverge_narrative: Record<string, unknown> | null;
  bounded_summary: string | null;
  engine_version: string | null;
  mcadams_answers: Record<string, string> | null;
  reflection_narrative: string | null;
  pre_report_chat: Array<{ role: 'user' | 'selene'; text: string }> | null;
}

export interface PriPersistenceAdapter {
  available: boolean;
  getConsent(): Promise<boolean>;
  setConsent(value: boolean): Promise<void>;
  getLatestSession(): Promise<PriSessionRow | null>;
  startSession(): Promise<string | null>;
  saveProgress(
    sessionId: string,
    answers: PriAnswers,
    idx: number,
    block: PriResumeRef['block'],
    mcadams: Record<string, string>,
    extra?: {
      reflection_narrative?: string;
      pre_report_chat?: Array<{ role: 'user' | 'selene'; text: string }>;
    },
  ): Promise<void>;
  complete(
    sessionId: string,
    result: PriResult,
    arcResult: Record<string, unknown> | null,
    divergeReflection: Record<string, unknown> | null,
    divergeNarrative: Record<string, unknown> | null,
    boundedSummary: string,
    mcadamsAnswers?: Record<string, string>,
    reflectionNarrative?: string,
    preReportChat?: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<void>;
}

const SESSION_COLUMNS =
  'id, status, last_active_at, resume_ref, richness, curiosity, reflection, narrative_identity, composite, richness_band, curiosity_band, reflection_band, narrative_band, curiosity_subdims, reflection_subdims, arc_result, diverge_reflection, diverge_narrative, bounded_summary, engine_version, mcadams_answers, reflection_narrative, pre_report_chat';

export function createPriPersistence(
  supabase: SupabaseClient,
  userId: string,
): PriPersistenceAdapter {
  let available = true;

  async function guard<T>(fallback: T, op: () => Promise<T>): Promise<T> {
    if (!available) return fallback;
    try {
      return await op();
    } catch (e) {
      console.warn('[wsai-pri] persistence unavailable:', e instanceof Error ? e.message : e);
      available = false;
      return fallback;
    }
  }

  return {
    get available() {
      return available;
    },

    getConsent: () =>
      guard(false, async () => {
        const { data, error } = await supabase
          .from('profiles')
          .select('consent_persist')
          .eq('id', userId)
          .maybeSingle();
        if (error) throw error;
        return data?.consent_persist === true;
      }),

    setConsent: (value: boolean) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('profiles')
          .upsert({ id: userId, consent_persist: value }, { onConflict: 'id' });
        if (error) throw error;
      }),

    getLatestSession: () =>
      guard(null, async () => {
        const { data, error } = await supabase
          .from('pri_sessions')
          .select(SESSION_COLUMNS)
          .eq('user_id', userId)
          .order('last_active_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return (data as PriSessionRow | null) ?? null;
      }),

    startSession: () =>
      guard(null, async () => {
        const { data, error } = await supabase
          .from('pri_sessions')
          .insert({
            user_id: userId,
            status: 'intake_in_progress',
            resume_ref: { idx: 0, answers: {}, block: 'A', mcadams: {} },
          })
          .select('id')
          .single();
        if (error) throw error;
        return (data as { id: string }).id;
      }),

    saveProgress: (sessionId, answers, idx, block, mcadams, extra) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('pri_sessions')
          .update({
            resume_ref: { idx, answers, block, mcadams, ...extra },
            status: 'intake_in_progress',
            last_active_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),

    complete: (sessionId, result, arcResult, divergeReflection, divergeNarrative, boundedSummary, mcadamsAnswers, reflectionNarrative, preReportChat) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('pri_sessions')
          .update({
            status: 'reflected',
            last_active_at: new Date().toISOString(),
            resume_ref: null,
            richness: result.richness.normalized,
            curiosity: result.curiosity.normalized,
            reflection: result.reflection.normalized,
            narrative_identity: result.narrative_identity.normalized,
            composite: result.composite,
            richness_band: result.richness.band,
            curiosity_band: result.curiosity.band,
            reflection_band: result.reflection.band,
            narrative_band: result.narrative_identity.band,
            curiosity_subdims: result.curiosity_subdims,
            reflection_subdims: result.reflection_subdims,
            arc_result: arcResult,
            diverge_reflection: divergeReflection,
            diverge_narrative: divergeNarrative,
            bounded_summary: boundedSummary,
            engine_version: result.engine_version,
            mcadams_answers: mcadamsAnswers ?? null,
            reflection_narrative: reflectionNarrative ?? null,
            pre_report_chat: preReportChat ?? null,
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),
  };
}
