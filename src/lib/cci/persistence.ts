/**
 * CCI persistence adapter — saves intake progress + results to wsai.cci_sessions
 * (migration 004). Same consent-first, error-tolerant pattern as PRI persistence.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { CciAnswers, CciResult, CciGateAnswer } from './engine';

export type CciSessionStatus = 'intake_in_progress' | 'reflected';

export interface CciResumeRef {
  idx: number;
  answers: CciAnswers;
  gate_answer: CciGateAnswer | null;
  section_id: string;
  pre_report_chat?: Array<{ role: 'user' | 'selene'; text: string }>;
}

export interface CciSessionRow {
  id: string;
  status: CciSessionStatus;
  last_active_at: string;
  gate_answer: CciGateAnswer | null;
  resume_ref: CciResumeRef | null;
  section1_facets: Record<string, number> | null;
  section2_facets: Record<string, number> | null;
  bounded_summary: string | null;
  engine_version: string | null;
  pre_report_chat: Array<{ role: 'user' | 'selene'; text: string }> | null;
}

export interface CciPersistenceAdapter {
  available: boolean;
  getConsent(): Promise<boolean>;
  setConsent(value: boolean): Promise<void>;
  getLatestSession(): Promise<CciSessionRow | null>;
  startSession(): Promise<string | null>;
  saveProgress(
    sessionId: string,
    answers: CciAnswers,
    idx: number,
    sectionId: string,
    gateAnswer: CciGateAnswer | null,
    preReportChat?: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<void>;
  complete(
    sessionId: string,
    result: CciResult,
    boundedSummary: string,
    preReportChat?: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<void>;
}

const SESSION_COLUMNS =
  'id, status, last_active_at, gate_answer, resume_ref, section1_facets, section2_facets, bounded_summary, engine_version, pre_report_chat';

export function createCciPersistence(
  supabase: SupabaseClient,
  userId: string,
): CciPersistenceAdapter {
  let available = true;

  async function guard<T>(fallback: T, op: () => Promise<T>): Promise<T> {
    if (!available) return fallback;
    try {
      return await op();
    } catch (e) {
      console.warn('[wsai-cci] persistence unavailable:', e instanceof Error ? e.message : e);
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
          .from('cci_sessions')
          .select(SESSION_COLUMNS)
          .eq('user_id', userId)
          .order('last_active_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return (data as CciSessionRow | null) ?? null;
      }),

    startSession: () =>
      guard(null, async () => {
        const { data, error } = await supabase
          .from('cci_sessions')
          .insert({
            user_id: userId,
            status: 'intake_in_progress',
            resume_ref: { idx: 0, answers: {}, gate_answer: null, section_id: 'cultural_self_orientation' },
          })
          .select('id')
          .single();
        if (error) throw error;
        return (data as { id: string }).id;
      }),

    saveProgress: (sessionId, answers, idx, sectionId, gateAnswer, preReportChat) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('cci_sessions')
          .update({
            resume_ref: {
              idx, answers, gate_answer: gateAnswer, section_id: sectionId,
              ...(preReportChat?.length ? { pre_report_chat: preReportChat } : {}),
            },
            gate_answer: gateAnswer,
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
          .from('cci_sessions')
          .update({
            status: 'reflected',
            last_active_at: new Date().toISOString(),
            resume_ref: null,
            gate_answer: result.gate_answer,
            section1_facets: result.section1,
            section2_facets: result.section2,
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
