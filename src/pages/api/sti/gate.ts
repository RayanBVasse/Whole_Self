/**
 * POST /api/sti/gate — Wall 1 only, server-side, deterministic. No LLM.
 *
 * Used by the room to screen every user free-text turn (e.g. follow-up
 * answers) before Selene proceeds. Always available (not behind the LLM
 * flag) — it is the safety checkpoint, not an LLM feature. On a safety route
 * we log a crisis_events row (variant only, never the text).
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { gateText } from '../../../lib/sti/selene';
import { GATE_VERSION } from '../../../lib/safety/crisisGate';
import { authenticate, json, logCrisisEvent } from '../../../lib/server/stiApi';

export const POST: APIRoute = async ({ request }) => {
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;

  let body: { text?: unknown; sessionId?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (typeof body.text !== 'string') return json(400, { error: 'text_required' });

  const result = gateText(body.text);
  if (result.decision !== 'CLEAR_TO_PROCEED') {
    await logCrisisEvent(
      auth,
      GATE_VERSION,
      result.variant,
      typeof body.sessionId === 'string' ? body.sessionId : null,
    );
    return json(200, { route: 'safety', variant: result.variant });
  }
  return json(200, { route: 'clear' });
};
