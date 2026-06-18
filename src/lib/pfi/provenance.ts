/**
 * PFI per-item provenance — educational notes shown after each answer via ↳ source toggle.
 *
 * Items are original statements inspired by the cited constructs; not verbatim
 * Self-Monitoring Scale, Self-Consciousness Scale, or any self-concept-differentiation measure.
 *
 * Phase 2 (contexts grid) has no per-item IDs — it uses user-defined context labels + 4 ratings,
 * computed into indices; no provenance entries needed for those.
 *
 * ⚠️ v0.1 DRAFT — notes are accurate paraphrases; verify against primary sources before public launch.
 * Deterministic: stored here, never generated at runtime.
 */

export interface ItemProvenance {
  construct: string;
  source: string;
  /** One-sentence educational note; may contain <em> emphasis. */
  note: string;
}

export const PROVENANCE: Record<string, ItemProvenance> = {
  // ── Phase 1 — Self-Monitoring ──────────────────────────────────────────
  'PFI-SM-01': {
    construct: 'Self-Monitoring',
    source: 'Snyder (1974)',
    note: `Snyder's self-monitoring — the tendency to observe social situations and adjust self-presentation accordingly; high monitors are socially flexible, low monitors are internally consistent.`,
  },
  'PFI-SM-02': {
    construct: 'Self-Monitoring',
    source: 'Snyder (1974)',
    note: `Behavioural flexibility and social calibration — the <em>skill</em> dimension of self-monitoring, distinct from the motivation to use it.`,
  },
  'PFI-SM-03': {
    construct: 'Self-Monitoring',
    source: 'Snyder (1974)',
    note: `The experience of being quite different across settings is high self-monitoring's downstream effect — it can feel natural or dissonant depending on the person.`,
  },
  'PFI-SM-04': {
    construct: 'Self-Monitoring',
    source: 'Snyder (1974)',
    note: `Low self-monitoring anchor — the tendency to present consistently regardless of audience; a different social style, not a lesser one.`,
  },
  'PFI-SM-05': {
    construct: 'Self-Monitoring',
    source: 'Snyder (1974)',
    note: `The decoupling of presentation from internal state — the ability to perform a contextual self independent of one's felt experience — is high self-monitoring's signature capacity.`,
  },

  // ── Phase 1 — Audience Awareness (Public Self-Consciousness) ──────────
  'PFI-AUD-06': {
    construct: 'Public Self-Consciousness',
    source: 'Fenigstein, Scheier & Buss (1975)',
    note: `Public self-consciousness — Fenigstein et al.'s construct; an awareness of the self as a social object, attended to from the outside.`,
  },
  'PFI-AUD-07': {
    construct: 'Public Self-Consciousness',
    source: 'Fenigstein, Scheier & Buss (1975)',
    note: `Heightened social monitoring — the ongoing tracking of how one's self-presentation lands with others; a sensitivity, not a flaw.`,
  },
  'PFI-AUD-08': {
    construct: 'Public Self-Consciousness',
    source: 'Fenigstein, Scheier & Buss (1975)',
    note: `Low public self-consciousness — the absence of ongoing audience-awareness; a different social orientation, reversed here to capture the full range.`,
  },
  'PFI-AUD-09': {
    construct: 'Public Self-Consciousness',
    source: 'Fenigstein, Scheier & Buss (1975); Goffman (1959)',
    note: `Selective self-disclosure — the strategic management of what one reveals about oneself as a function of audience awareness.`,
  },

  // ── Phase 1 — Cross-Context Consistency ───────────────────────────────
  'PFI-CON-10': {
    construct: 'Cross-Context Consistency',
    source: 'Donahue, Robins, Roberts & John (1993)',
    note: `Low self-concept differentiation — the self is relatively consistent across major life roles; family-self and work-self feel like the same person.`,
  },
  'PFI-CON-11': {
    construct: 'Cross-Context Consistency',
    source: 'Donahue, Robins, Roberts & John (1993)',
    note: `Cross-context identity consistency — the felt experience of one continuous self rather than multiple context-specific ones.`,
  },
  'PFI-CON-12': {
    construct: 'Cross-Context Consistency',
    source: 'Donahue, Robins, Roberts & John (1993); Linville (1985)',
    note: `High self-concept differentiation — the self varies considerably across roles; later and cross-cultural research shows this is often adaptive, not fragmentation.`,
  },

  // ── Phase 1 — Presentation Effort ─────────────────────────────────────
  'PFI-EFF-13': {
    construct: 'Presentation Effort',
    source: 'Goffman (1959)',
    note: `Presentation effort is a signal of misfit between the demanded performance and the naturally expressed self; effort is a cost, not a character flaw.`,
  },
  'PFI-EFF-14': {
    construct: 'Presentation Effort',
    source: 'Goffman (1959)',
    note: `The energetic cost of sustained persona management — when the gap between performed and experienced self becomes depleting.`,
  },
  'PFI-EFF-15': {
    construct: 'Presentation Effort',
    source: 'Goffman (1959)',
    note: `Low presentation effort — the experience of most self-presentations as natural rather than constructed; reversed here to capture the full effort spectrum.`,
  },

  // ── Phase 1 — Felt Alignment ───────────────────────────────────────────
  'PFI-ALN-16': {
    construct: 'Felt Self-Alignment',
    source: 'Goffman (1959)',
    note: `The hidden self — the experience of there being a self not given permission to appear in most of one's social contexts.`,
  },
  'PFI-ALN-17': {
    construct: 'Felt Self-Alignment',
    source: 'Goffman (1959)',
    note: `Felt self-expression access — the experience of one's core self as generally available to the people in one's life; reversed here to capture the alignment spectrum.`,
  },
  'PFI-ALN-18': {
    construct: 'Felt Self-Alignment',
    source: 'Goffman (1959)',
    note: `Experienced self-presentation gap — the sense of performing a version of the self rather than expressing it; common across settings, not a pathology.`,
  },
};
