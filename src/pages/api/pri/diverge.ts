/**
 * POST /api/pri/diverge — narrative cross-validation for PRI dimensions.
 *
 * Tries the upstream NARRATIVE_FLOW_URL/diverge service first. Falls back to
 * the deterministic TS lexicon analysis (src/lib/pri/analyse.ts) for
 * self_reflection and narrative_identity when the upstream is not configured
 * or returns an error.
 *
 * psychological_richness has no deterministic fallback yet (Phase 6); it
 * returns 503 when the upstream is unavailable.
 *
 * Keeps NARRATIVE_FLOW_SECRET server-side only.
 *
 * Body: { dimension, self_report_score, narrative_text, sessionId? }
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { authenticate, json } from '../../../lib/server/stiApi';
import { divergePri } from '../../../lib/pri/analyse';

const FLOW_URL    = process.env.NARRATIVE_FLOW_URL    ?? import.meta.env?.NARRATIVE_FLOW_URL    ?? '';
const FLOW_SECRET = process.env.NARRATIVE_FLOW_SECRET ?? import.meta.env?.NARRATIVE_FLOW_SECRET ?? '';

const ALLOWED_DIMENSIONS = new Set([
  'narrative_identity',
  'self_reflection',
  'psychological_richness',
]);

const DETERMINISTIC_DIMENSIONS = new Set([
  'narrative_identity',
  'self_reflection',
]);

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;

  let body: {
    dimension?: unknown;
    self_report_score?: unknown;
    narrative_text?: unknown;
    sessionId?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (typeof body.dimension !== 'string' || !ALLOWED_DIMENSIONS.has(body.dimension)) {
    return json(400, { error: 'invalid_dimension' });
  }
  if (typeof body.self_report_score !== 'number') return json(400, { error: 'score_required' });
  if (typeof body.narrative_text !== 'string' || !body.narrative_text.trim()) {
    return json(400, { error: 'narrative_text_required' });
  }

  // Typed locals after validation.
  const dimension        = body.dimension;
  const self_report_score = body.self_report_score;
  const narrative_text   = body.narrative_text;

  // ── External service (primary) ────────────────────────────────────────────
  if (FLOW_URL && FLOW_SECRET) {
    try {
      const upstream = await fetch(`${FLOW_URL}/diverge`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${FLOW_SECRET}`,
        },
        body: JSON.stringify({ dimension, self_report_score, narrative_text }),
      });
      if (upstream.ok) return json(200, await upstream.json());
      console.error('[wsai-pri] diverge upstream error', upstream.status);
      // fall through to deterministic
    } catch (e) {
      console.error('[wsai-pri] diverge fetch failed', e);
      // fall through to deterministic
    }
  }

  // ── Deterministic fallback ────────────────────────────────────────────────
  if (!DETERMINISTIC_DIMENSIONS.has(dimension)) {
    return json(503, { error: 'narrative_flow_not_configured' });
  }
  return json(200, divergePri(dimension, self_report_score, narrative_text));
};
