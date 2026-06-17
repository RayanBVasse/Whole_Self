/**
 * CCI Explore Mode knowledge-base loader.
 *
 * Schema: STI-canonical topics[] (paragraph / references[] / elicitation_followup / captures).
 *   short         → used for section-break interstitials
 *   paragraph     → full panel content
 *   why_it_matters / researchers / claim_note → retained as bonus fields
 *   attach_to     → ["module:CCI"] | ["section:<id>"]
 *   trigger       → ["module_start"] | ["section_break"] | ["on_demand"] (any combo)
 */
import rawKb from './cci_explore_kb.json';

export interface CciKbEntry {
  id: string;
  attach_to: string[];
  trigger: string[];
  title: string;
  paragraph: string;
  short: string;
  references: string[];
  elicitation_followup: string;
  captures: string;
  why_it_matters: string;
  researchers: string[];
  claim_note: string;
}

interface RawKb {
  topics: CciKbEntry[];
}

export const CCI_KB_ENTRIES: CciKbEntry[] = (rawKb as unknown as RawKb).topics;

/** Entry shown once at module start (trigger includes "module_start"). */
export function getModuleStartEntry(): CciKbEntry | undefined {
  return CCI_KB_ENTRIES.find((e) => e.trigger.includes('module_start'));
}

/** Entry shown at the section break after a given section (trigger "section_break", attach_to matches). */
export function getSectionBreakEntry(sectionId: string): CciKbEntry | undefined {
  return CCI_KB_ENTRIES.find(
    (e) => e.trigger.includes('section_break') && e.attach_to.includes(`section:${sectionId}`),
  );
}

/** All on-demand entries for a section (or module-level). */
export function getOnDemandEntries(sectionId: string): CciKbEntry[] {
  return CCI_KB_ENTRIES.filter(
    (e) =>
      e.trigger.includes('on_demand') &&
      (e.attach_to.includes(`section:${sectionId}`) || e.attach_to.includes('module:CCI')),
  );
}
