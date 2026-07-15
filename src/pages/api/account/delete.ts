/**
 * POST /api/account/delete — permanently delete all of the user's Whole Self data.
 *
 * Self-serve, single-use erase (GDPR). Deletes the caller's own rows from every
 * wsai table via RLS (owner policies allow owner DELETE on all tables). The
 * global Living-Literature login (auth.users) is NOT touched — the user can
 * still sign in and see an empty dashboard, and request a reset by email.
 *
 * Body: { confirm: "DELETE" } — guards against accidental calls.
 * Auth: Bearer token.
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { authenticate, json } from '../../../lib/server/stiApi';

// Child/leaf tables first, then sessions, then profiles last. (Session FKs are
// ON DELETE CASCADE, so order can't cause violations — this is just tidy.)
const DELETE_ORDER = [
  'chat_logs', 'crisis_events', 'narratives', 'self_portrait', 'whole_self_reports',
  'sti_sessions', 'pri_sessions', 'pfi_sessions', 'cci_sessions', 'bti_sessions',
] as const;

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;
  const { userId, db } = auth;

  let body: { confirm?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (body.confirm !== 'DELETE') return json(400, { error: 'confirm_required' });

  const failed: string[] = [];
  for (const t of DELETE_ORDER) {
    const { error } = await db.from(t).delete().eq('user_id', userId);
    if (error) failed.push(t);
  }
  // profiles is keyed by id — removing it also clears stored consent flags.
  const prof = await db.from('profiles').delete().eq('id', userId);
  if (prof.error) failed.push('profiles');

  if (failed.length) {
    console.error('[wsai/account/delete] incomplete:', failed.join(', '));
    return json(500, { error: 'delete_incomplete', tables: failed });
  }
  return json(200, { ok: true });
};
