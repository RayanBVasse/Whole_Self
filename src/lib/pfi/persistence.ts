/**
 * PFI persistence adapter — saves intake progress + results to wsai.pfi_sessions
 * (migration 005). Same consent-first, error-tolerant guard() pattern as PRI/CCI.
 *
 * Resume ref is richer than PRI/CCI — it captures the current phase,
 * phase1 partial answers, the list of named contexts, and the current
 * position within per-context rating (context_idx + item_key_idx).
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { PfiAnswers, PfiContextEntry, PfiResult } from './engine';

export type PfiPhase = 'phase1' | 'context_elicit' | 'context_rate' | 'pre_report_chat' | 'complete';
export type PfiSessionStatus = 'intake_in_progress' | 'reflected';

export interface PfiResumeRef {
  phase: PfiPhase;
  phase1_idx: number;
  phase1_answers: PfiAnswers;
  contexts: PfiContextEntry[];
  context_idx: number;
  item_key_idx: number;
  pre_report_chat?: Array<{ role: 'user' | 'selene'; text: string }>;
}

export interface PfiSessionRow {
  id: string;
  status: PfiSessionStatus;
  last_active_at: string;
  resume_ref: PfiResumeRef | null;
  phase1_facets: Record<string, number> | null;
  pfi_indices: Record<string, number | string> | null;
  contexts: PfiContextEntry[] | null;
  bounded_summary: string | null;
  engine_version: string | null;
  pre_report_chat: Array<{ role: 'user' | 'selene'; text: string }> | null;
}

export interface PfiPersistenceAdapter {
  available: boolean;
  getConsent(): Promise<boolean>;
  setConsent(value: boolean): Promise<void>;
  getLatestSession(): Promise<PfiSessionRow | null>;
  startSession(): Promise<string | null>;
  saveProgress(
    sessionId: string,
    ref: PfiResumeRef,
  ): Promise<void>;
  complete(
    sessionId: string,
    result: PfiResult,
    boundedSummary: string,
    preReportChat?: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<void>;
}

const SESSION_COLUMNS =
  'id, status, last_active_at, resume_ref, phase1_facets, pfi_indices, contexts, bounded_summary, engine_version, pre_report_chat';

export function createPfiPersistence(
  supabase: SupabaseClient,
  userId: string,
): PfiPersistenceAdapter {
  let available = true;

  async function guard<T>(fallback: T, op: () => Promise<T>): Promise<T> {
    if (!available) return fallback;
    try {
      return await op();
    } catch (e) {
      console.warn('[wsai-pfi] persistence unavailable:', e instanceof Error ? e.message : e);
      available = false;
      return fallback;
    }
  }

  return {
    get available() { return available; },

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
          .from('pfi_sessions')
          .select(SESSION_COLUMNS)
          .eq('user_id', userId)
          .order('last_active_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return (data as PfiSessionRow | null) ?? null;
      }),

    startSession: () =>
      guard(null, async () => {
        const initialRef: PfiResumeRef = {
          phase: 'phase1',
          phase1_idx: 0,
          phase1_answers: {},
          contexts: [],
          context_idx: 0,
          item_key_idx: 0,
        };
        const { data, error } = await supabase
          .from('pfi_sessions')
          .insert({
            user_id: userId,
            status: 'intake_in_progress',
            resume_ref: initialRef,
          })
          .select('id')
          .single();
        if (error) throw error;
        return (data as { id: string }).id;
      }),

    saveProgress: (sessionId, ref) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('pfi_sessions')
          .update({
            resume_ref: ref,
            status: 'intake_in_progress',
            last_active_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),

    complete: (sessionId, result, boundedSummary, preReportChat) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('pfi_sessions')
          .update({
            status: 'reflected',
            last_active_at: new Date().toISOString(),
            resume_ref: null,
            phase1_facets: result.phase1_facets,
            pfi_indices: result.indices as unknown as Record<string, number | string>,
            contexts: result.contexts,
            bounded_summary: boundedSummary,
            engine_version: result.engine_version,
            pre_report_chat: preReportChat ?? null,
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),
  };
}
