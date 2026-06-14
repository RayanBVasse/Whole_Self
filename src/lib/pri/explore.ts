/**
 * PRI Explore Mode knowledge-base loader.
 * Same pattern as src/lib/sti/explore.ts — same determinism rules apply:
 * paragraph + references rendered verbatim from fixture; LLM never authors
 * the science or citations.
 */
import rawKb from './explore_kb.json';

export interface PriExploreTopic {
  id: string;
  title: string;
  paragraph: string;
  references: string[];
  elicitation_followup: string;
  captures: string;
}

export const PRI_EXPLORE_TOPICS: PriExploreTopic[] = (rawKb as { topics: PriExploreTopic[] }).topics;

export function getPriTopic(id: string): PriExploreTopic | undefined {
  return PRI_EXPLORE_TOPICS.find((t) => t.id === id);
}

/** Self-portrait storage key for a PRI explore answer. */
export function priExploreKey(topicId: string): string {
  return `explore:pri:${topicId}`;
}

/** Reverse-map a storage key back to a human-readable title, or null. */
export function priExploreLabel(key: string): string | null {
  const m = key.match(/^explore:pri:(.+)$/);
  if (!m) return null;
  return getPriTopic(m[1])?.title ?? null;
}
