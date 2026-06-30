/**
 * BTI persistence adapter — saves intake progress + results to wsai.bti_sessions
 * (migration 006). Same consent-first, error-tolerant guard() pattern as PRI/CCI/PFI.
 *
 * Resume ref captures: mode, current phase, per-phase answer dicts,
 * phase4 domain selection + ratings in progress.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { BtiAnswers, BtiDomainRating, BtiMode, BtiResult } from './engine';

export interface BtiSessionFact {
  id: string;
  source: string;        // e.g. 'BTI/boundary/category_exchange' or 'BTI/domains/Family'
  tag: string;           // e.g. 'engagement_note' | 'gift_cost'
  text: string;
  ts: string;
  wall1_passed: boolean;
  personal: boolean;     // true = user's own life → feeds report; false = engagement/abstract only
  scored: boolean;
}

export type BtiPhase =
  | 'mode_choice'
  | 'phase1'
  | 'phase2'
  | 'phase3'
  | 'phase4_select'
  | 'phase4_rate'
  | 'pre_report_chat'
  | 'complete';

export type BtiSessionStatus = 'intake_in_progress' | 'reflected';

export interface BtiResumeRef {
  mode: BtiMode | null;
  phase: BtiPhase;
  phase1_idx: number;
  phase1_answers: BtiAnswers;
  phase2_idx: number;
  phase2_answers: BtiAnswers;
  phase3_idx: number;
  phase3_answers: BtiAnswers;
  phase4_domains: string[];
  phase4_ratings: Array<{ domain: string; nourishing?: number; constraining?: number }>;
  phase4_domain_idx: number;
  phase4_item_key_idx: number;
  pre_report_chat?: Array<{ role: 'user' | 'selene'; text: string }>;
  facts?: BtiSessionFact[];
}

export interface BtiSessionRow {
  id: string;
  status: BtiSessionStatus;
  last_active_at: string;
  mode: BtiMode | null;
  resume_ref: BtiResumeRef | null;
  phase1_scores: Record<string, number> | null;
  phase2_top: Array<{ facet: string; score: number }> | null;
  phase3_summary: string | null;
  phase4_ratings: BtiDomainRating[] | null;
  bounded_summary: string | null;
  engine_version: string | null;
  session_facts: BtiSessionFact[] | null;
  pre_report_chat: Array<{ role: 'user' | 'selene'; text: string }> | null;
}

export interface BtiPersistenceAdapter {
  available: boolean;
  getConsent(): Promise<boolean>;
  setConsent(value: boolean): Promise<void>;
  getLatestSession(): Promise<BtiSessionRow | null>;
  startSession(): Promise<string | null>;
  saveProgress(sessionId: string, ref: BtiResumeRef): Promise<void>;
  complete(
    sessionId: string,
    result: BtiResult,
    boundedSummary: string,
    sessionFacts?: BtiSessionFact[],
    preReportChat?: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<void>;
}

const SESSION_COLUMNS =
  'id, status, last_active_at, mode, resume_ref, phase1_scores, phase2_top, phase3_summary, phase4_ratings, bounded_summary, engine_version, session_facts, pre_report_chat';

const INITIAL_REF: BtiResumeRef = {
  mode: null,
  phase: 'mode_choice',
  phase1_idx: 0,
  phase1_answers: {},
  phase2_idx: 0,
  phase2_answers: {},
  phase3_idx: 0,
  phase3_answers: {},
  phase4_domains: [],
  phase4_ratings: [],
  phase4_domain_idx: 0,
  phase4_item_key_idx: 0,
};

export function createBtiPersistence(
  supabase: SupabaseClient,
  userId: string,
): BtiPersistenceAdapter {
  let available = true;

  async function guard<T>(fallback: T, op: () => Promise<T>): Promise<T> {
    if (!available) return fallback;
    try {
      return await op();
    } catch (e) {
      console.warn('[wsai-bti] persistence unavailable:', e instanceof Error ? e.message : e);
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
          .from('bti_sessions')
          .select(SESSION_COLUMNS)
          .eq('user_id', userId)
          .order('last_active_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return (data as BtiSessionRow | null) ?? null;
      }),

    startSession: () =>
      guard(null, async () => {
        const { data, error } = await supabase
          .from('bti_sessions')
          .insert({ user_id: userId, status: 'intake_in_progress', resume_ref: INITIAL_REF })
          .select('id')
          .single();
        if (error) throw error;
        return (data as { id: string }).id;
      }),

    saveProgress: (sessionId, ref) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('bti_sessions')
          .update({
            resume_ref: ref,
            mode: ref.mode,
            status: 'intake_in_progress',
            last_active_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),

    complete: (sessionId, result, boundedSummary, sessionFacts, preReportChat) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('bti_sessions')
          .update({
            status: 'reflected',
            last_active_at: new Date().toISOString(),
            resume_ref: null,
            mode: result.mode,
            phase1_scores: result.phase1,
            phase2_top: result.phase2_top,
            phase3_summary: result.phase3_answers
              ? JSON.stringify(result.phase3_answers)
              : null,
            phase4_ratings: result.phase4,
            bounded_summary: boundedSummary,
            engine_version: result.engine_version,
            session_facts: sessionFacts ?? null,
            pre_report_chat: preReportChat ?? null,
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),
  };
}
