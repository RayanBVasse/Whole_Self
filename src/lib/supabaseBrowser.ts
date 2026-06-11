/**
 * Browser Supabase client for WSAI.
 *
 * WSAI shares the Living Literature Supabase project, so a user's reader
 * account works here directly (the accounts live in the shared `auth.users`).
 * Sign-in is client-side, matching the rest of the LL ecosystem; the session
 * persists in localStorage on the wsai origin. Data access is additionally
 * protected server-side by Row-Level Security (schema `wsai`).
 *
 * Returns null when the public env vars are not configured, so callers can
 * show a clear "not configured" message instead of crashing.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

export function getSupabaseBrowser(): SupabaseClient | null {
  if (client) return client;

  const url = import.meta.env.PUBLIC_SUPABASE_URL;
  const key = import.meta.env.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;

  client = createClient(url, key, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
    },
    // Data calls from this client target the WSAI schema; auth is unaffected.
    db: { schema: 'wsai' },
  });
  return client;
}
