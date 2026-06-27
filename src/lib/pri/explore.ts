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
  /** For section_start entries only: one-line hook shown as a mandatory interstitial. */
  short?: string;
  /** For section_start entries only: claim boundary shown below the hook. */
  claim_note?: string;
  researchers?: string[];
  /** e.g. ["phase:emotional_granularity"] or ["module:PRI"] */
  attach_to?: string[];
  /** "on_demand" = panel chip; "section_start" = mandatory interstitial before section items. */
  trigger?: string[];
}

export const PRI_EXPLORE_TOPICS: PriExploreTopic[] = (rawKb as { topics: PriExploreTopic[] }).topics;

export function getPriTopic(id: string): PriExploreTopic | undefined {
  return PRI_EXPLORE_TOPICS.find((t) => t.id === id);
}

/**
 * Returns the section_start entry for a given section id, if one exists.
 * Used to show the mandatory interstitial before that section's items.
 */
export function getSectionStartEntry(sectionId: string): PriExploreTopic | undefined {
  return PRI_EXPLORE_TOPICS.find(
    (t) =>
      t.trigger?.includes('section_start') &&
      t.attach_to?.includes(`phase:${sectionId}`),
  );
}

/**
 * Returns the section_break entry for a completed phase id (e.g. 'psychological_richness').
 * Shown as a mandatory interstitial at the boundary after that section's items finish.
 */
export function getPriSectionBreakEntry(phaseId: string): PriExploreTopic | undefined {
  return PRI_EXPLORE_TOPICS.find(
    (t) =>
      t.trigger?.includes('section_break') &&
      t.attach_to?.includes(`phase:${phaseId}`),
  );
}

/**
 * Returns all on_demand entries for a given section id.
 * Includes entries attached to the whole module (attach_to: ["module:PRI"]).
 */
export function getOnDemandEntries(sectionId: string): PriExploreTopic[] {
  return PRI_EXPLORE_TOPICS.filter(
    (t) =>
      t.trigger?.includes('on_demand') &&
      (t.attach_to?.includes(`phase:${sectionId}`) || t.attach_to?.includes('module:PRI')),
  );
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
