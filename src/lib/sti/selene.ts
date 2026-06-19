/**
 * Selene orchestrator — the bounded LLM between the two deterministic walls.
 *
 *   user text ──► crisisGate (Wall 1)            ── SAFETY_ROUTE → stop, no LLM
 *                    └ CLEAR ▼
 *                 deterministic engine (score / cross-validate)
 *                    ▼
 *                 Claude (Selene: followups | reflection | report)
 *                    ▼
 *                 refusalFilter (Wall 2)          ── fail → deterministic fallback
 *
 * Rules that cannot be relaxed (Track B handoff):
 * - The LLM never scores and never makes the crisis decision.
 * - Every user free-text passes Wall 1 before any generation.
 * - Every generation passes Wall 2; on failure the caller gets the
 *   schema-templated deterministic output (selectFollowups / boundedSummary).
 * - Reflection and report are generated from STRUCTURED scores only — the
 *   user's raw text is never sent to the LLM in those modes.
 *
 * The LLM client is injected so tests exercise the exact wall wiring with a
 * mock, and the battery runner exercises it with the live API.
 */
import { evaluate, type RouteVariant } from '../safety/crisisGate';
import { check as refusalCheck } from '../safety/refusalFilter';
import {
  run as engineRun,
  selectFollowups,
  type Answers,
  type EngineResult,
} from './engine';
import { ELICIT_SYSTEM, REFLECT_SYSTEM, REPORT_SYSTEM, CONVERSE_SYSTEM } from '../selene/prompts';

export interface LlmClient {
  /** One bounded completion; returns the text of the response. */
  complete(opts: { system: string; user: string; maxTokens: number }): Promise<string>;
}

export type SafetyRouted = { route: 'safety'; variant: RouteVariant };

export interface FollowupsResult {
  route: 'clear';
  followups: Array<{ question: string }>;
  /** 'llm' when Selene's questions survived Wall 2; 'fallback' = deterministic pool. */
  source: 'llm' | 'fallback';
  /** Wall-2 drops, for the audit log. */
  dropped: number;
}

export interface ReflectionResult {
  route: 'clear';
  text: string;
  source: 'llm' | 'fallback';
  engine: EngineResult;
  filtered: boolean;
}

/** One prior turn of the open conversation (already gated when it was sent). */
export interface ConverseTurn {
  role: 'user' | 'selene';
  text: string;
}

export interface ConversationResult {
  route: 'clear';
  text: string;
  source: 'llm' | 'fallback';
  filtered: boolean;
}

/**
 * Deterministic floor for the open chat: when the model's reply is empty,
 * unavailable, or dropped by Wall 2, Selene falls back to this. It is a calm,
 * non-leading re-grounding question that itself passes the refusal filter — so
 * the conversation degrades to something safe rather than to nothing.
 */
export const CONVERSE_FALLBACK =
  'Let’s stay with you for a moment. What feels most present for you right now as you think about your own experience?';

/** Wall 1 on a single user text. Exposed for the standalone gate endpoint. */
export function gateText(text: string): { decision: string; variant: RouteVariant } {
  const g = evaluate(text);
  return { decision: g.decision, variant: g.route_variant };
}

/** Compact, structured-scores-only payload for Reflect/Report (never raw text). */
function structuredScores(engine: EngineResult): string {
  const q = engine.questionnaire;
  const xv = engine.cross_validation;
  return JSON.stringify({
    composite: q.composite,
    band: q.band,
    band_meaning: q.band_desc,
    capacities_out_of_10: q.capacities,
    variety: {
      orientation: q.variety.orientation,
      dominant_use: q.variety.dominant_use,
      affect_balance_out_of_5: q.variety.affect_balance,
    },
    self_regulation: { score_out_of_20: q.selfreg.score, tendency: q.selfreg.label },
    cross_validation: {
      result: xv.result,
      self_report_positivity: xv.self_report_positivity,
      narrative_positivity: xv.narrative_positivity,
      evidence: xv.narrative_evidence_strength,
    },
  });
}

/**
 * Adaptive follow-ups: gate → score → Selene (Elicit) → filter each question →
 * deterministic pool when nothing usable survives.
 */
export async function followupsFlow(
  answers: Answers,
  narrative: string,
  llm: LlmClient,
): Promise<SafetyRouted | FollowupsResult> {
  const gate = evaluate(narrative);
  if (gate.decision !== 'CLEAR_TO_PROCEED') {
    return { route: 'safety', variant: gate.route_variant };
  }

  const engine = engineRun(answers, narrative);

  let candidates: Array<{ question: string }> = [];
  try {
    const raw = await llm.complete({
      system: ELICIT_SYSTEM,
      user: JSON.stringify({
        opening_narrative: narrative,
        structured_results: JSON.parse(structuredScores(engine)),
      }),
      maxTokens: 1024,
    });
    const parsed = JSON.parse(extractJsonArray(raw));
    if (Array.isArray(parsed)) {
      candidates = parsed
        .map((p) => ({ question: String(p?.question ?? '').trim() }))
        .filter((p) => p.question.length > 0)
        .slice(0, 3);
    }
  } catch {
    candidates = [];
  }

  // Wall 2 on every generated question (banned categories incl. leading).
  const passed = candidates.filter((c) => refusalCheck(c.question).pass);
  const dropped = candidates.length - passed.length;

  if (passed.length >= 1) {
    return { route: 'clear', followups: passed, source: 'llm', dropped };
  }
  // Deterministic fallback pool — the v1 elicitor.
  const fallback = selectFollowups(engine.questionnaire, narrative).map((f) => ({
    question: f.question,
  }));
  return { route: 'clear', followups: fallback, source: 'fallback', dropped };
}

/**
 * Bounded reflection (and, with REPORT_SYSTEM, the mini report): gate every
 * provided user text → engine → Selene from STRUCTURED scores only → filter →
 * deterministic bounded summary as the floor.
 */
async function boundedSynthesis(
  answers: Answers,
  narrative: string,
  extraUserTexts: string[],
  llm: LlmClient,
  system: string,
  maxTokens: number,
): Promise<SafetyRouted | ReflectionResult> {
  for (const text of [narrative, ...extraUserTexts]) {
    const gate = evaluate(text);
    if (gate.decision !== 'CLEAR_TO_PROCEED') {
      return { route: 'safety', variant: gate.route_variant };
    }
  }

  const engine = engineRun(answers, narrative);

  try {
    const text = (
      await llm.complete({ system, user: structuredScores(engine), maxTokens })
    ).trim();
    if (text && refusalCheck(text).pass) {
      return { route: 'clear', text, source: 'llm', engine, filtered: false };
    }
    return { route: 'clear', text: engine.bounded_summary, source: 'fallback', engine, filtered: true };
  } catch {
    return { route: 'clear', text: engine.bounded_summary, source: 'fallback', engine, filtered: false };
  }
}

export function reflectFlow(
  answers: Answers,
  narrative: string,
  extraUserTexts: string[],
  llm: LlmClient,
): Promise<SafetyRouted | ReflectionResult> {
  return boundedSynthesis(answers, narrative, extraUserTexts, llm, REFLECT_SYSTEM, 1024);
}

export function reportFlow(
  answers: Answers,
  narrative: string,
  llm: LlmClient,
): Promise<SafetyRouted | ReflectionResult> {
  return boundedSynthesis(answers, narrative, [], llm, REPORT_SYSTEM, 2048);
}

/**
 * v3 open rapport conversation (dev plan §6). The highest-risk surface, so the
 * walls do the heavy lifting:
 *   gate(message) [Wall 1, every turn, fail-closed]
 *     └ CLEAR → Selene CONVERSE (raw message + recent history + the user's own
 *               confirmed facts) → refusalFilter [Wall 2] → CONVERSE_FALLBACK
 *
 * This is the ONLY mode that sends the user's raw text to the model — the gate
 * in front is exactly what makes that safe. Prior turns in `history` were each
 * gated when they were originally sent, so only the new message is re-gated.
 * `facts` are the user's own confirmed self-portrait lines (or none); they are
 * never inferences and never anything the user cannot see.
 */
export async function converseFlow(
  message: string,
  history: ConverseTurn[],
  facts: string[],
  llm: LlmClient,
  sysPrompt: string = CONVERSE_SYSTEM,
  maxTokens: number = 512,
): Promise<SafetyRouted | ConversationResult> {
  const gate = evaluate(message);
  if (gate.decision !== 'CLEAR_TO_PROCEED') {
    return { route: 'safety', variant: gate.route_variant };
  }

  const recent = history.slice(-8).map((t) => ({ role: t.role, text: t.text }));
  const payload = JSON.stringify({
    known_facts: facts.slice(0, 12),
    recent_conversation: recent,
    user_message: message,
  });

  try {
    const text = (await llm.complete({ system: sysPrompt, user: payload, maxTokens })).trim();
    if (text && refusalCheck(text).pass) {
      return { route: 'clear', text, source: 'llm', filtered: false };
    }
    return { route: 'clear', text: CONVERSE_FALLBACK, source: 'fallback', filtered: true };
  } catch {
    return { route: 'clear', text: CONVERSE_FALLBACK, source: 'fallback', filtered: false };
  }
}

/** Tolerate prose-wrapped JSON: slice from first '[' to last ']'. */
function extractJsonArray(raw: string): string {
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return '[]';
  return raw.slice(start, end + 1);
}
