/**
 * POST /api/pri/diverge — server-side proxy from Vercel → narrative-flow /diverge.
 *
 * Keeps NARRATIVE_FLOW_SECRET server-side. Called after Block C narrative and
 * after McAdams prompts (narrative_identity dimension).
 *
 * Body: { dimension, self_report_score, narrative_text, sessionId? }
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { authenticate, json } from '../../../lib/server/stiApi';

const FLOW_URL = process.env.NARRATIVE_FLOW_URL ?? import.meta.env?.NARRATIVE_FLOW_URL ?? '';
const FLOW_SECRET = process.env.NARRATIVE_FLOW_SECRET ?? import.meta.env?.NARRATIVE_FLOW_SECRET ?? '';

const ALLOWED_DIMENSIONS = new Set([
  'narrative_identity',
  'self_reflection',
  'psychological_richness',
]);

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;

  if (!FLOW_URL || !FLOW_SECRET) return json(503, { error: 'narrative_flow_not_configured' });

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

  try {
    const upstream = await fetch(`${FLOW_URL}/diverge`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${FLOW_SECRET}`,
      },
      body: JSON.stringify({
        dimension: body.dimension,
        self_report_score: body.self_report_score,
        narrative_text: body.narrative_text,
      }),
    });
    if (!upstream.ok) {
      console.error('[wsai-pri] diverge upstream error', upstream.status);
      return json(502, { error: 'diverge_upstream_error' });
    }
    const data = await upstream.json();
    return json(200, data);
  } catch (e) {
    console.error('[wsai-pri] diverge fetch failed', e);
    return json(502, { error: 'diverge_fetch_failed' });
  }
};
