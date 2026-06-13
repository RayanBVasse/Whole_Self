/**
 * POST /api/sti/reflect — Selene's bounded reflection.
 *
 * Wall 1 on the narrative AND every follow-up answer → engine → Selene Reflect
 * from STRUCTURED scores only (raw text never reaches the model in this mode)
 * → Wall 2 → deterministic bounded summary fallback. 503 until
 * WSAI_LLM_ENABLED=true. Body: { answers, narrative, followupAnswers?,
 * sessionId?, turn? }.
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { reflectFlow } from '../../../lib/sti/selene';
import type { Answers } from '../../../lib/sti/engine';
import { GATE_VERSION } from '../../../lib/safety/crisisGate';
import { REFLECT_SYSTEM } from '../../../lib/selene/prompts';
import { createAnthropicLlm, promptHash, SELENE_MODEL } from '../../../lib/server/llm';
import { authenticate, json, llmEnabled, logCrisisEvent, logExchange } from '../../../lib/server/stiApi';

export const POST: APIRoute = async ({ request }) => {
  if (!llmEnabled()) return json(503, { error: 'llm_disabled' });
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;

  let body: {
    answers?: Answers;
    narrative?: unknown;
    followupAnswers?: unknown;
    sessionId?: unknown;
    turn?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (!body.answers || typeof body.narrative !== 'string') {
    return json(400, { error: 'answers_and_narrative_required' });
  }
  const extras = Array.isArray(body.followupAnswers)
    ? body.followupAnswers.filter((t): t is string => typeof t === 'string')
    : [];
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : null;
  const turn = typeof body.turn === 'number' ? body.turn : 0;

  const llm = createAnthropicLlm();
  if (!llm) return json(503, { error: 'llm_not_configured' });

  let result;
  try {
    result = await reflectFlow(body.answers, body.narrative, extras, llm);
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
    text: result.text,
    model: SELENE_MODEL,
    promptHash: promptHash(REFLECT_SYSTEM),
    filtered: result.filtered,
  });
  // The client renders the deterministic report card from `engine`; the LLM
  // text is connective tissue only.
  return json(200, {
    route: 'clear',
    text: result.text,
    source: result.source,
    engine: result.engine,
  });
};
