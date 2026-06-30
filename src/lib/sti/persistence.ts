/**
 * STI persistence adapter — saves intake progress + results to the `wsai`
 * Supabase schema (the browser client already targets it via db.schema).
 *
 * Consent-first (§11): nothing is written until profiles.consent_persist is
 * true, which the room asks for plainly before the first save. Error-tolerant:
 * any failure (schema not exposed, network, RLS) flips `available` to false
 * and the room continues ephemerally — saving must never block the intake.
 *
 * One row per RUN: a retake starts a new row, so completed runs accumulate as
 * the longitudinal record. RLS (001) restricts every row to its owner.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Answers, EngineResult } from './engine';

export type SessionStatus = 'intake_in_progress' | 'intake_complete' | 'reflected' | 'active_chat';

export interface StiResumeRef {
  idx: number;
  answers: Answers;
  /** Set once the user moves past the Likert items into free-text phases. */
  phase?: 'narrative' | 'followups' | 'pre_report_chat';
  /** The opening narrative, saved after Wall 1 clears. */
  narrative?: string;
  /** LLM-generated follow-up questions (question strings). */
  followup_questions?: string[];
  /** User answers to those follow-ups, in order. */
  followup_answers?: string[];
  /** Pre-report bounded chat turns (user + selene alternating). */
  pre_report_chat?: Array<{ role: 'user' | 'selene'; text: string }>;
  /** Set when the user triggers the mini-report (or completes all follow-ups).
   *  Survives page reload so the session stays locked even before completeMini runs. */
  mini_report_triggered?: boolean;
  /** LLM prose saved alongside the trigger flag so a reload reuses the same text
   *  rather than re-calling the LLM and producing a different report. */
  mini_report_text?: string;
}

export interface SessionRow {
  id: string;
  status: SessionStatus;
  last_active_at: string;
  resume_ref: StiResumeRef | null;
  composite: number | null;
  band: string | null;
  capacities: Record<string, number> | null;
  variety: Record<string, unknown> | null;
  selfreg: Record<string, unknown> | null;
  cross_validation: Record<string, unknown> | null;
  bounded_summary: string | null;
  followups: Array<{ question: string }> | null;
  followup_answers: string[] | null;
  pre_report_chat: Array<{ role: 'user' | 'selene'; text: string }> | null;
}

export interface PersistenceAdapter {
  /** False when saving is unusable (no consent yet still counts as available). */
  available: boolean;
  getConsent(): Promise<boolean>;
  setConsent(value: boolean): Promise<void>;
  getLatestSession(): Promise<SessionRow | null>;
  /** Create a new run; returns its id (null on failure). */
  startSession(): Promise<string | null>;
  saveProgress(
    sessionId: string,
    answers: Answers,
    idx: number,
    extra?: Omit<StiResumeRef, 'idx' | 'answers'>,
  ): Promise<void>;
  complete(
    sessionId: string,
    answers: Answers,
    result: EngineResult,
    narrative: string,
    followupAnswers?: string[],
    preReportChat?: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<void>;
  /** Lock the session as mini-report complete: sets status → intake_complete,
   *  clears resume_ref, stores scores + LLM prose in bounded_summary. */
  completeMini(sessionId: string, result: EngineResult, miniReportText: string, followupAnswers?: string[]): Promise<void>;
  completePostChat(
    sessionId: string,
    preReportChat: Array<{ role: 'user' | 'selene'; text: string }>,
  ): Promise<void>;
}

const SESSION_COLUMNS =
  'id, status, last_active_at, resume_ref, composite, band, capacities, variety, selfreg, cross_validation, bounded_summary, followups, followup_answers, pre_report_chat';

export function createSupabasePersistence(
  supabase: SupabaseClient,
  userId: string,
): PersistenceAdapter {
  let available = true;

  /** Run an operation; on any error, log once, mark unavailable, return fallback. */
  async function guard<T>(fallback: T, op: () => Promise<T>): Promise<T> {
    if (!available) return fallback;
    try {
      return await op();
    } catch (e) {
      console.warn('[wsai] persistence unavailable:', e instanceof Error ? e.message : e);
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
          .from('sti_sessions')
          .select(SESSION_COLUMNS)
          .eq('user_id', userId)
          .order('last_active_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        return (data as SessionRow | null) ?? null;
      }),

    startSession: () =>
      guard(null, async () => {
        const { data, error } = await supabase
          .from('sti_sessions')
          .insert({
            user_id: userId,
            status: 'intake_in_progress',
            resume_ref: { idx: 0, answers: {} },
          })
          .select('id')
          .single();
        if (error) throw error;
        return (data as { id: string }).id;
      }),

    saveProgress: (sessionId, answers, idx, extra) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('sti_sessions')
          .update({
            resume_ref: { idx, answers, ...extra },
            status: 'intake_in_progress',
            last_active_at: new Date().toISOString(),
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),

    complete: (sessionId, answers, result, narrative, followupAnswers, preReportChat) =>
      guard(undefined, async () => {
        const q = result.questionnaire;
        const { error } = await supabase
          .from('sti_sessions')
          .update({
            status: 'reflected',
            last_active_at: new Date().toISOString(),
            resume_ref: null,
            answers,
            composite: q.composite,
            band: q.band,
            capacities: q.capacities,
            variety: q.variety,
            selfreg: q.selfreg,
            cross_validation: result.cross_validation,
            bounded_summary: result.bounded_summary,
            followups: result.followups,
            followup_answers: followupAnswers ?? null,
            pre_report_chat: preReportChat ?? null,
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
        const narr = await supabase.from('narratives').insert({
          session_id: sessionId,
          user_id: userId,
          role: 'opening',
          text: narrative,
        });
        if (narr.error) throw narr.error;
      }),

    completeMini: (sessionId, result, miniReportText, followupAnswers) =>
      guard(undefined, async () => {
        const q = result.questionnaire;
        const { error } = await supabase
          .from('sti_sessions')
          .update({
            status: 'intake_complete',
            last_active_at: new Date().toISOString(),
            resume_ref: null,
            composite: q.composite,
            band: q.band,
            capacities: q.capacities,
            variety: q.variety,
            selfreg: q.selfreg,
            cross_validation: result.cross_validation,
            bounded_summary: miniReportText,
            followups: result.followups,
            followup_answers: followupAnswers ?? null,
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),

    completePostChat: (sessionId, preReportChat) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('sti_sessions')
          .update({
            status: 'reflected',
            last_active_at: new Date().toISOString(),
            pre_report_chat: preReportChat,
          })
          .eq('id', sessionId)
          .eq('user_id', userId);
        if (error) throw error;
      }),
  };
}
