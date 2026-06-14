/**
 * POST /api/pri/arc — server-side proxy from Vercel → narrative-flow /arc.
 *
 * Keeps NARRATIVE_FLOW_SECRET server-side. Accepts ordered narrative texts
 * (McAdams high / low / turning prompts) and returns redemption/contamination
 * arc scores. Never called from the browser directly.
 *
 * Body: { texts: string[], sessionId?: string }
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { authenticate, json } from '../../../lib/server/stiApi';

const FLOW_URL = process.env.NARRATIVE_FLOW_URL ?? import.meta.env?.NARRATIVE_FLOW_URL ?? '';
const FLOW_SECRET = process.env.NARRATIVE_FLOW_SECRET ?? import.meta.env?.NARRATIVE_FLOW_SECRET ?? '';

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;

  if (!FLOW_URL || !FLOW_SECRET) return json(503, { error: 'narrative_flow_not_configured' });

  let body: { texts?: unknown; sessionId?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (!Array.isArray(body.texts) || body.texts.length < 2) {
    return json(400, { error: 'texts_required' });
  }
  const texts = body.texts.filter((t): t is string => typeof t === 'string');
  if (texts.length < 2) return json(400, { error: 'texts_must_be_strings' });

  try {
    const upstream = await fetch(`${FLOW_URL}/arc`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${FLOW_SECRET}`,
      },
      body: JSON.stringify({ texts }),
    });
    if (!upstream.ok) {
      console.error('[wsai-pri] arc upstream error', upstream.status);
      return json(502, { error: 'arc_upstream_error' });
    }
    const data = await upstream.json();
    return json(200, data);
  } catch (e) {
    console.error('[wsai-pri] arc fetch failed', e);
    return json(502, { error: 'arc_fetch_failed' });
  }
};
