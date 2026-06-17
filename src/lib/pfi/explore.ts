/**
 * PFI Explore Mode knowledge-base loader.
 *
 * Schema: same as CCI KB (short / body / why_it_matters / researchers / source / claim_note).
 * attach_to uses "phase:" prefix (not "section:") — phase:phase1_dispositional, phase:phase2_contexts_grid.
 * trigger: "module_start" | "phase_start" | "on_demand" (any combo).
 *
 * No elicitation_followup — panel is informational only.
 */
import rawKb from './pfi_explore_kb.json';

export interface PfiKbEntry {
  id: string;
  attach_to: string[];
  trigger: string[];
  title: string;
  short: string;
  body: string;
  why_it_matters: string;
  researchers: string[];
  source: string;
  claim_note: string;
}

interface RawKb {
  entries: PfiKbEntry[];
}

export const PFI_KB_ENTRIES: PfiKbEntry[] = (rawKb as unknown as RawKb).entries;

/** Shown once at module start. */
export function getModuleStartEntry(): PfiKbEntry | undefined {
  return PFI_KB_ENTRIES.find((e) => e.trigger.includes('module_start'));
}

/** Shown as mandatory interstitial at the start of a given phase. */
export function getPhaseStartEntry(phaseId: string): PfiKbEntry | undefined {
  return PFI_KB_ENTRIES.find(
    (e) => e.trigger.includes('phase_start') && e.attach_to.includes(`phase:${phaseId}`),
  );
}

/** All on-demand entries for a phase (or module-level). */
export function getOnDemandEntries(phaseId: string): PfiKbEntry[] {
  return PFI_KB_ENTRIES.filter(
    (e) =>
      e.trigger.includes('on_demand') &&
      (e.attach_to.includes(`phase:${phaseId}`) || e.attach_to.includes('module:PFI')),
  );
}
