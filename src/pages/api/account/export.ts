/**
 * GET /api/account/export — download all of the user's Whole Self data as JSON.
 *
 * Export-before-delete (GDPR). User-scoped: reads only the caller's own rows via
 * RLS (owner policies on every wsai table). No LLM, no service role. This is the
 * WSAI data only — the global Living-Literature login is separate.
 *
 * Auth: Bearer token (same as other /api/* routes).
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { authenticate, json } from '../../../lib/server/stiApi';

const USER_TABLES = [
  'sti_sessions', 'pri_sessions', 'pfi_sessions', 'cci_sessions', 'bti_sessions',
  'narratives', 'self_portrait', 'chat_logs', 'crisis_events', 'whole_self_reports',
] as const;

export const GET: APIRoute = async ({ request }) => {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const { userId, db } = auth;

  const tables: Record<string, unknown> = {};

  // profiles is keyed by id (= auth user id); everything else by user_id.
  const prof = await db.from('profiles').select('*').eq('id', userId);
  tables.profiles = prof.data ?? [];

  for (const t of USER_TABLES) {
    const { data } = await db.from(t).select('*').eq('user_id', userId);
    tables[t] = data ?? [];
  }

  const payload = JSON.stringify(
    {
      export_of: 'Whole Self with AI',
      note: 'Your WSAI data only. Your Living-Literature login is separate and not included here.',
      user_id: userId,
      exported_at: new Date().toISOString(),
      tables,
    },
    null,
    2,
  );

  return new Response(payload, {
    status: 200,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': `attachment; filename="whole-self-data-${userId.slice(0, 8)}.json"`,
      'Cache-Control': 'no-store',
    },
  });
};
