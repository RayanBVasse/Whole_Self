/**
 * POST /api/sti/report — the STI-only mini report (bounded synthesis).
 *
 * Same spine as reflect: Wall 1 → engine → Selene Report from STRUCTURED
 * scores only → Wall 2 → deterministic bounded summary fallback. 503 until
 * WSAI_LLM_ENABLED=true. Body: { answers, narrative, sessionId?, turn? }.
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { reportFlow } from '../../../lib/sti/selene';
import type { Answers } from '../../../lib/sti/engine';
import { GATE_VERSION } from '../../../lib/safety/crisisGate';
import { REPORT_SYSTEM } from '../../../lib/selene/prompts';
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
    result = await reportFlow(body.answers, body.narrative, llm);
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
    promptHash: promptHash(REPORT_SYSTEM),
    filtered: result.filtered,
  });
  return json(200, { route: 'clear', text: result.text, source: result.source });
};
