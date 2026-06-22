/**
 * POST /api/bti/gate — Wall 1 crisis gate for the Beyond Tribes (BTI) module.
 *
 * Called for all Selene message text in the open conversation.
 * BTI has no free-text custom labels (Phase 4 domains are fixed), so Wall 1
 * is invoked only via the post-report chat.
 *
 * Response: { route: 'clear' } or { route: 'safety', variant: string | null }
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
