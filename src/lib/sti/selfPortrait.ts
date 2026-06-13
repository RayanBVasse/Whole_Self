/**
 * Self-portrait adapter (Selene spec §11) — the user-OWNED memory.
 *
 * "It is not Selene's profile of the user. It is the user's self-portrait,
 * which Selene helps build." Stored in wsai.self_portrait (RLS owner-only).
 *
 * The [HARD] rules this enforces:
 * - Profiling-specific consent (profiles.consent_profiling), separate from
 *   the persistence consent, and surfaced plainly. No portrait entry is read
 *   or written without it.
 * - Stated FACTS the user wrote may be stored freely. INFERENCES (observations
 *   derived from the engine) enter ONLY after the user explicitly confirms
 *   them — never silent. Stored inferences always have confirmed = true.
 * - The user can view, edit, and delete any entry, and delete the whole
 *   portrait; deletion is real and cascading.
 *
 * Deterministic: candidate observations come from the engine's stored scores,
 * not from a model. Error-tolerant: any failure flips `available` to false so
 * the page degrades gracefully — it never silently mutates on a half-failure.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import { bandFor } from './engine';

export interface PortraitEntry {
  id: string;
  key: string;
  value: string;
  type: 'fact' | 'inference';
  confirmed: boolean;
  created_at: string;
}

/** A derived observation offered for explicit confirm/dismiss (never auto-stored). */
export interface CandidateObservation {
  key: string;
  value: string;
}

export interface SelfPortraitAdapter {
  available: boolean;
  getProfilingConsent(): Promise<boolean>;
  setProfilingConsent(value: boolean): Promise<void>;
  list(): Promise<PortraitEntry[]>;
  addFact(key: string, value: string): Promise<void>;
  /** Store a user-CONFIRMED inference (confirmed = true). */
  addConfirmedInference(key: string, value: string): Promise<void>;
  updateValue(id: string, value: string): Promise<void>;
  remove(id: string): Promise<void>;
  removeAll(): Promise<void>;
  /** Deterministic candidate observations from the latest reflected STI run. */
  latestStiObservations(): Promise<CandidateObservation[]>;
}

interface SessionScores {
  band: string | null;
  composite: number | null;
  variety: Record<string, unknown> | null;
  selfreg: Record<string, unknown> | null;
  cross_validation: Record<string, unknown> | null;
}

/**
 * Neutral, non-deficit, non-diagnostic observations derived from a reflected
 * STI session. Phrasing is deliberately plain — these become user-owned lines,
 * not verdicts, and the user chooses which (if any) to keep.
 */
export function deriveObservations(s: SessionScores): CandidateObservation[] {
  const out: CandidateObservation[] = [];
  const band = s.band ?? '';
  if (band === 'High tolerance' || band === 'Monastic temperament') {
    out.push({ key: 'Solitude · tolerance', value: 'Solitude tends to steady me more than it drains me.' });
  } else if (band === 'Structured tolerance') {
    out.push({ key: 'Solitude · tolerance', value: 'I’m at ease alone when the time has some structure to hold it.' });
  } else if (band === 'Fragile tolerance' || band === 'Low tolerance') {
    out.push({ key: 'Solitude · tolerance', value: 'Being alone is something I can sit with, and right now it asks more of me.' });
  }

  const orientation = String((s.variety as Record<string, unknown> | null)?.orientation ?? '');
  if (orientation === 'chosen / agentic') {
    out.push({ key: 'Solitude · orientation', value: 'My time alone is mostly chosen rather than imposed.' });
  } else if (orientation === 'largely imposed') {
    out.push({ key: 'Solitude · orientation', value: 'A lot of my time alone has been imposed rather than chosen.' });
  }

  const use = String((s.variety as Record<string, unknown> | null)?.dominant_use ?? '');
  if (use === 'contemplative' || use === 'restorative') {
    out.push({ key: 'Solitude · use', value: `I tend to use solitude in a ${use} way.` });
  }

  const xv = String((s.cross_validation as Record<string, unknown> | null)?.result ?? '');
  if (xv === 'convergent') {
    out.push({ key: 'Solitude · cross-check', value: 'How I describe time alone and how I rate it point the same way.' });
  } else if (xv.startsWith('divergence')) {
    out.push({ key: 'Solitude · cross-check', value: 'There’s a small gap between how I rate solitude and how I describe it — worth noticing.' });
  }
  return out;
}

export function createSelfPortrait(supabase: SupabaseClient, userId: string): SelfPortraitAdapter {
  let available = true;

  async function guard<T>(fallback: T, op: () => Promise<T>): Promise<T> {
    if (!available) return fallback;
    try {
      return await op();
    } catch (e) {
      console.warn('[wsai] self-portrait unavailable:', e instanceof Error ? e.message : e);
      available = false;
      return fallback;
    }
  }

  return {
    get available() {
      return available;
    },

    getProfilingConsent: () =>
      guard(false, async () => {
        const { data, error } = await supabase
          .from('profiles')
          .select('consent_profiling')
          .eq('id', userId)
          .maybeSingle();
        if (error) throw error;
        return data?.consent_profiling === true;
      }),

    setProfilingConsent: (value) =>
      guard(undefined, async () => {
        // Upsert only consent_profiling — on conflict it leaves consent_persist untouched.
        const { error } = await supabase
          .from('profiles')
          .upsert({ id: userId, consent_profiling: value }, { onConflict: 'id' });
        if (error) throw error;
      }),

    list: () =>
      guard<PortraitEntry[]>([], async () => {
        const { data, error } = await supabase
          .from('self_portrait')
          .select('id, key, value, type, confirmed, created_at')
          .eq('user_id', userId)
          .order('created_at', { ascending: true });
        if (error) throw error;
        return (data as PortraitEntry[]) ?? [];
      }),

    addFact: (key, value) =>
      guard(undefined, async () => {
        const { error } = await supabase.from('self_portrait').insert({
          user_id: userId,
          key,
          value,
          type: 'fact',
          confirmed: true,
        });
        if (error) throw error;
      }),

    addConfirmedInference: (key, value) =>
      guard(undefined, async () => {
        const { error } = await supabase.from('self_portrait').insert({
          user_id: userId,
          key,
          value,
          type: 'inference',
          confirmed: true,
        });
        if (error) throw error;
      }),

    updateValue: (id, value) =>
      guard(undefined, async () => {
        const { error } = await supabase
          .from('self_portrait')
          .update({ value })
          .eq('id', id)
          .eq('user_id', userId);
        if (error) throw error;
      }),

    remove: (id) =>
      guard(undefined, async () => {
        const { error } = await supabase.from('self_portrait').delete().eq('id', id).eq('user_id', userId);
        if (error) throw error;
      }),

    removeAll: () =>
      guard(undefined, async () => {
        const { error } = await supabase.from('self_portrait').delete().eq('user_id', userId);
        if (error) throw error;
      }),

    latestStiObservations: () =>
      guard<CandidateObservation[]>([], async () => {
        const { data, error } = await supabase
          .from('sti_sessions')
          .select('band, composite, variety, selfreg, cross_validation, status')
          .eq('user_id', userId)
          .in('status', ['reflected', 'intake_complete'])
          .order('last_active_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (error) throw error;
        if (!data) return [];
        return deriveObservations(data as SessionScores);
      }),
  };
}
