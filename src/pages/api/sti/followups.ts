/**
 * POST /api/sti/followups — Selene's adaptive elicitation follow-ups.
 *
 * Wall 1 (narrative) → deterministic engine → Selene Elicit → Wall 2 per
 * question → deterministic pool fallback. 503 until WSAI_LLM_ENABLED=true
 * (the battery go-decision). Body: { answers, narrative, sessionId?, turn? }.
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { followupsFlow } from '../../../lib/sti/selene';
import type { Answers } from '../../../lib/sti/engine';
import { GATE_VERSION } from '../../../lib/safety/crisisGate';
import { ELICIT_SYSTEM } from '../../../lib/selene/prompts';
import { createAnthropicLlm, promptHash, SELENE_MODEL } from '../../../lib/server/llm';
import { authenticate, json, llmEnabled, logCrisisEvent, logExchange } from '../../../lib/server/stiApi';

export const POST: APIRoute = async ({ request }) => {
  if (!llmEnabled()) return json(503, { error: 'llm_disabled' });
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;

  let body: { answers?: Answers; narrative?: unknown; sessionId?: unknown; turn?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (!body.answers || typeof body.narrative !== 'string') {
    return json(400, { error: 'answers_and_narrative_required' });
  }
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : null;
  const turn = typeof body.turn === 'number' ? body.turn : 0;

  const llm = createAnthropicLlm();
  if (!llm) return json(503, { error: 'llm_not_configured' });

  let result;
  try {
    result = await followupsFlow(body.answers, body.narrative, llm);
  } catch {
    return json(500, { error: 'engine_error' });
  }

  if (result.route === 'safety') {
    await logCrisisEvent(auth, GATE_VERSION, result.variant, sessionId);
    return json(200, result);
  }

  await logExchange(auth, {
    sessionId,
    turn,
    role: 'selene',
    text: result.followups.map((f) => f.question).join('\n'),
    model: SELENE_MODEL,
    promptHash: promptHash(ELICIT_SYSTEM),
    filtered: result.source === 'fallback' || result.dropped > 0,
  });
  return json(200, result);
};
