/**
 * Explore Mode — the curated "tell me more" knowledge base for Solitude (STI).
 *
 * The content is PROVIDED, never generated (ClaudeCode_ExploreMode_Instruction):
 * the paragraph and references are rendered verbatim from the bundled fixture
 * `explore_kb.json`; the LLM does not author the science or the citations. The
 * Explore loop is therefore deterministic — it works in the scripted trial with
 * the LLM disabled, and the only free text is the user's follow-up answer, which
 * passes the crisis gate (Wall 1) before anything is stored.
 *
 * Status: the KB is v0.1 DRAFT, flagged for primary-source verification (esp.
 * the neuroscience claims) before public launch — same discipline as the
 * educational/provenance notes. Safe to wire for the trial; citations not final.
 */
import kb from './explore_kb.json';

export interface ExploreTopic {
  id: string;
  title: string;
  paragraph: string;
  references: string[];
  elicitation_followup: string;
  captures: string;
}

export const EXPLORE_DIMENSION: string = (kb as { dimension: string }).dimension;
export const EXPLORE_TOPICS: ExploreTopic[] = (kb as { topics: ExploreTopic[] }).topics;

export function getTopic(id: string): ExploreTopic | undefined {
  return EXPLORE_TOPICS.find((t) => t.id === id);
}

/** The self_portrait key under which a topic's follow-up answer is stored. */
export function exploreKey(topicId: string): string {
  return `explore:${topicId}`;
}

/** Friendly label for an `explore:<id>` portrait key (falls back to the raw key). */
export function exploreLabel(key: string): string | null {
  if (!key.startsWith('explore:')) return null;
  const topic = getTopic(key.slice('explore:'.length));
  return topic ? topic.title : key;
}
