/**
 * POST /api/cci/converse — Selene's open conversation for the Cross-Cultural (CCI) module.
 *
 * Same wall wiring as /api/pri/converse — Wall 1 on every message before any
 * generation, CONVERSE_SYSTEM (which already covers Cross-Cultural as a domain),
 * Wall 2 on every reply, 503 until LLM enabled.
 *
 * CCI has no narrative elicitation — open conversation is the only LLM path here.
 */
export const prerender = false;

import type { APIRoute } from 'astro';
import { converseFlow, type ConverseTurn } from '../../../lib/sti/selene';
import { GATE_VERSION } from '../../../lib/safety/crisisGate';
import { PRE_CHAT_CCI_SYSTEM } from '../../../lib/selene/prompts';
import { createAnthropicLlm, promptHash, SELENE_MODEL } from '../../../lib/server/llm';
import {
  authenticate,
  json,
  llmEnabled,
  logCrisisEvent,
  logExchange,
  type AuthedContext,
} from '../../../lib/server/stiApi';

async function loadConfirmedFacts(ctx: AuthedContext): Promise<string[]> {
  try {
    const { data: profile } = await ctx.db
      .from('profiles')
      .select('consent_profiling')
      .eq('id', ctx.userId)
      .maybeSingle();
    if (profile?.consent_profiling !== true) return [];
    const { data } = await ctx.db
      .from('self_portrait')
      .select('key, value, confirmed')
      .eq('user_id', ctx.userId)
      .eq('confirmed', true)
      .order('created_at', { ascending: true })
      .limit(12);
    return (data ?? []).map((r: { key: string; value: string }) => `${r.key}: ${r.value}`);
  } catch {
    return [];
  }
}

export const POST: APIRoute = async ({ request }) => {
  if (!llmEnabled()) return json(503, { error: 'llm_disabled' });
  const auth = await authenticate(request);
  if (auth instanceof Response) return auth;

  let body: { message?: unknown; history?: unknown; sessionId?: unknown; turn?: unknown; lastTurn?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  if (typeof body.message !== 'string' || !body.message.trim()) {
    return json(400, { error: 'message_required' });
  }
  if (body.message.length > 1500) return json(400, { error: 'input_too_long' });
  const history: ConverseTurn[] = Array.isArray(body.history)
    ? body.history
        .filter(
          (t): t is ConverseTurn =>
            !!t && (t.role === 'user' || t.role === 'selene') && typeof t.text === 'string',
        )
        .map((t) => ({ role: t.role, text: t.text }))
    : [];
  const sessionId = typeof body.sessionId === 'string' ? body.sessionId : null;
  const turn = typeof body.turn === 'number' ? body.turn : 0;
  const lastTurn = body.lastTurn === true;

  const llm = createAnthropicLlm();
  if (!llm) return json(503, { error: 'llm_not_configured' });

  const facts = await loadConfirmedFacts(auth);

  const systemPrompt = lastTurn
    ? PRE_CHAT_CCI_SYSTEM + '\n\nThis is the final exchange. The user will see their reflection immediately after your response. Close naturally — do NOT end with a question, as they cannot reply again.'
    : PRE_CHAT_CCI_SYSTEM;

  let result;
  try {
    result = await converseFlow(body.message, history, facts, llm, systemPrompt, 160);
  } catch {
    return json(500, { error: 'converse_error' });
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
    promptHash: promptHash(systemPrompt),
    filtered: result.filtered,
  });
  return json(200, { route: 'clear', text: result.text, source: result.source });
};
