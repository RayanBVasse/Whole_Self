/**
 * BTI Explore Mode knowledge-base loader.
 *
 * Schema: STI-canonical topics[] (paragraph / references[] / elicitation_followup / captures).
 * attach_to uses canonical phase keys: phase:phase1_patterns, phase:phase2_mechanisms,
 * phase:phase3_capacity — matching the item-bank JSON keys exactly.
 *
 * Note: phase2_mechanisms has NO KB entry — render with no interstitial.
 *
 * Triggers:
 *   module_start  → bti-intro
 *   phase_start   → bti-four-patterns (phase1), bti-capacity (phase3)
 *   on_demand     → all entries
 *   report        → bti-not-types (shown as framing line in report card, also on-demand)
 */
import rawKb from './bti_explore_kb.json';

export interface BtiKbEntry {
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
  // section_break fields (optional — only on sb entries)
  recap?: string;
  preview?: string;
  element_type?: 'question' | 'trivia';
  question_text?: string;
  question_ack?: string;
  engagement_only?: boolean;
}

interface RawKb {
  topics: BtiKbEntry[];
}

export const BTI_KB_ENTRIES: BtiKbEntry[] = (rawKb as unknown as RawKb).topics;

export function getModuleStartEntry(): BtiKbEntry | undefined {
  return BTI_KB_ENTRIES.find((e) => e.trigger.includes('module_start'));
}

export function getPhaseStartEntry(phaseId: string): BtiKbEntry | undefined {
  return BTI_KB_ENTRIES.find(
    (e) => e.trigger.includes('phase_start') && e.attach_to.includes(`phase:${phaseId}`),
  );
}

/** The "not-types" entry to surface as a framing line at report time. */
export function getReportFramingEntry(): BtiKbEntry | undefined {
  return BTI_KB_ENTRIES.find((e) => e.trigger.includes('report'));
}

/** Section-break interstitial for a given boundary (e.g. 'fusion_transactional'). */
export function getSectionBreakEntry(boundary: string): BtiKbEntry | undefined {
  return BTI_KB_ENTRIES.find(
    (e) =>
      e.trigger.includes('section_break') &&
      e.attach_to.includes(`boundary:${boundary}`),
  );
}

export function getOnDemandEntries(phaseOrModuleId: string): BtiKbEntry[] {
  return BTI_KB_ENTRIES.filter(
    (e) =>
      e.trigger.includes('on_demand') &&
      (e.attach_to.includes(`phase:${phaseOrModuleId}`) ||
        e.attach_to.includes(`module:${phaseOrModuleId}`) ||
        e.attach_to.includes('module:BTI')),
  );
}
