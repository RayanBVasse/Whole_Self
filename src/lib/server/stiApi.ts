/**
 * Shared plumbing for the /api/sti/* endpoints.
 *
 * - Feature flag: WSAI_LLM_ENABLED must be "true" in the server env before any
 *   LLM endpoint serves users (the hard gate: the 30-profile battery must be
 *   run and inspected first; flipping the flag is the explicit go decision).
 *   The /gate endpoint is deterministic and exempt from the flag.
 * - Auth: every endpoint requires a Supabase access token (Authorization:
 *   Bearer). The same token scopes a server-side Supabase client so audit
 *   writes (chat_logs, crisis_events) pass RLS as the user.
 * - Audit: per exchange we log model, system-prompt hash, output and whether
 *   Wall 2 filtered it (spec §12). Crisis routes log a crisis_events row —
 *   variant only, never the text. Logging failures never block the response.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export function llmEnabled(): boolean {
  return (process.env.WSAI_LLM_ENABLED ?? import.meta.env?.WSAI_LLM_ENABLED) === 'true';
}

export function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export interface AuthedContext {
  userId: string;
  /** User-scoped client (RLS applies) targeting the wsai schema. */
  db: SupabaseClient;
}

export async function authenticate(request: Request): Promise<AuthedContext | Response> {
  const url = process.env.PUBLIC_SUPABASE_URL ?? import.meta.env?.PUBLIC_SUPABASE_URL;
  const anon = process.env.PUBLIC_SUPABASE_ANON_KEY ?? import.meta.env?.PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return json(503, { error: 'auth_not_configured' });

  const header = request.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return json(401, { error: 'missing_token' });

  const db = createClient(url, anon, {
    db: { schema: 'wsai' },
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data, error } = await db.auth.getUser(token);
  if (error || !data.user) return json(401, { error: 'invalid_token' });
  return { userId: data.user.id, db };
}

export async function logCrisisEvent(
  ctx: AuthedContext,
  gateVersion: string,
  variant: string | null,
  sessionId: string | null,
): Promise<void> {
  try {
    await ctx.db.from('crisis_events').insert({
      user_id: ctx.userId,
      session_id: sessionId,
      gate_version: gateVersion,
      variant,
    });
  } catch {
    /* audit must never block the safety response */
  }
}

export async function logExchange(
  ctx: AuthedContext,
  opts: {
    sessionId: string | null;
    turn: number;
    role: 'selene' | 'system';
    text: string;
    model: string;
    promptHash: string;
    filtered: boolean;
  },
): Promise<void> {
  try {
    await ctx.db.from('chat_logs').insert({
      user_id: ctx.userId,
      session_id: opts.sessionId,
      turn: opts.turn,
      role: opts.role,
      text: opts.text,
      llm_model: opts.model,
      prompt_hash: opts.promptHash,
      filtered: opts.filtered,
    });
  } catch {
    /* audit failures are logged server-side only */
  }
}
