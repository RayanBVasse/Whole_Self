/**
 * Static facet → education mapping for the Whole Self report.
 * Source: Report_Education_Mapping_DRAFT.md (author-validated).
 * Selection is fixed/deterministic — never LLM-chosen.
 * Hard rule: general_pattern lines describe the construct/world; they never rank the user.
 */

export interface EducationEntry {
  kb_entry: string;
  reference: string;
  general_pattern: string;
}

export const educationMap: Record<string, EducationEntry> = {
  // ── STI — Solitude ────────────────────────────────────────────────────────
  'sti.solitude': {
    kb_entry: 'sti_ex_01',
    reference: 'Coplan & Bowker (2014); Nguyen, Ryan & Deci (2018)',
    general_pattern:
      "Solitude isn't loneliness: time alone that's chosen tends to restore, while time alone that's imposed often doesn't — and many people find the same quiet both wanted and a little uneasy.",
  },

  // ── PRI — Inner Life ──────────────────────────────────────────────────────
  'pri.psychological_richness': {
    kb_entry: 'pri_ex_02',
    reference: 'Oishi & Westgate (2022)',
    general_pattern:
      "Beyond 'happy' or 'meaningful,' some lives are psychologically rich — varied and perspective-shifting; people who feel this often point to range and surprise more than constant pleasantness.",
  },
  'pri.curiosity': {
    kb_entry: 'pri_ex_05',
    reference: 'Kashdan et al. (2018)',
    general_pattern:
      "Curiosity isn't one thing — it comes in several flavours, and people are curious in different mixes rather than simply more or less curious.",
  },
  'pri.self_reflection_insight': {
    kb_entry: 'pri_ex_06',
    reference: 'Grant et al. (2002); Trapnell & Campbell (1999)',
    general_pattern:
      "Reflecting a great deal and understanding a great deal are separable; turning things over without reaching clarity is common, and is closer to rumination than to insight.",
  },
  'pri.narrative_identity': {
    kb_entry: 'pri_ex_03',
    reference: 'McAdams (1993); McLean et al. (2020)',
    general_pattern:
      "People commonly read their lives as a story; coherence often builds with time, and tends to feel lower mid-chapter — which is ordinary, not a fault.",
  },
  'pri.emotional_granularity': {
    kb_entry: 'pri-emotional-granularity',
    reference: 'Barrett et al. (2001)',
    general_pattern:
      "People vary in how finely they name feelings; finer naming tends to support handling them — and it can be learned.",
  },

  // ── PFI — Persona Fluidity ────────────────────────────────────────────────
  'pfi.self_monitoring': {
    kb_entry: 'pfi-self-monitoring',
    reference: 'Snyder (1974)',
    general_pattern:
      "Some people read a room and adjust; others stay much the same everywhere — both are common social styles, and neither is more honest.",
  },
  'pfi.audience_awareness': {
    kb_entry: 'pfi-public-self-consciousness',
    reference: 'Fenigstein, Scheier & Buss (1975)',
    general_pattern:
      "Being attuned to how you come across is a sensitivity many people share; it sharpens social radar and can also raise the pressure to perform.",
  },
  'pfi.cross_context_consistency': {
    kb_entry: 'pfi-many-selves',
    reference: 'Linville (1985); Donahue et al. (1993)',
    general_pattern:
      "Feeling like a different person at work than at home is common, and is often skilful adaptation rather than fragmentation.",
  },
  'pfi.presentation_effort': {
    kb_entry: 'pfi-front-back-stage',
    reference: 'Goffman (1959)',
    general_pattern:
      "Everyone manages impressions 'front stage'; the meaningful question isn't whether you do it but what it costs you.",
  },
  'pfi.felt_alignment': {
    kb_entry: 'pfi-intro',
    reference: 'Goffman (1959)',
    general_pattern:
      "Most people feel more themselves in some settings than in others — the contrast is ordinary.",
  },

  // ── CCI — Cross-Cultural ──────────────────────────────────────────────────
  'cci.self_construal': {
    kb_entry: 'cci-self-construal',
    reference: 'Markus & Kitayama (1991); Singelis (1994)',
    general_pattern:
      "Cultures and people vary in defining the self more by personal traits and goals, or more by roles and relationships; most carry a blend of both.",
  },
  'cci.horizontal_vertical': {
    kb_entry: 'cci-horizontal-vertical',
    reference: 'Triandis & Gelfand (1998)',
    general_pattern:
      "People differ in leaning toward equality or toward rank and standing; these are cultural styles, not marks of character.",
  },
  'cci.harmony_face': {
    kb_entry: 'cci-harmony-face',
    reference: 'Hall (1976); Ting-Toomey (1988)',
    general_pattern:
      "Saying things directly and signalling them indirectly are both communication styles — neither is more honest.",
  },
  'cci.acculturation': {
    kb_entry: 'cci-acculturation',
    reference: 'Berry (1997)',
    general_pattern:
      "Keeping your heritage culture and engaging a new one are two separate dials, not one — and many people keep both.",
  },
  'cci.bicultural_integration': {
    kb_entry: 'cci-bicultural-integration',
    reference: 'Benet-Martínez & Haritatos (2005)',
    general_pattern:
      "Some people feel their cultures as one blended whole, others as in tension; both are normal and can shift over time.",
  },
  'cci.frame_switching': {
    kb_entry: 'cci-frame-switching',
    reference: 'Hong et al. (2000)',
    general_pattern:
      "Shifting how you act across cultural settings is a common bicultural skill, not a sign of being two-faced.",
  },

  // ── BTI — Belonging ───────────────────────────────────────────────────────
  'bti.category': {
    kb_entry: 'bti-need-to-belong',
    reference: 'Baumeister & Leary (1995); Swann et al. (2012); Prentice, Miller & Lightdale (1994)',
    general_pattern:
      "Many people define part of who they are through a group they belong to; identity-based belonging is common and carries both deep togetherness and the risk of losing the self.",
  },
  'bti.relational': {
    kb_entry: 'bti-sb-3',
    reference: 'Clark & Mills (1979); Prentice et al. (1994)',
    general_pattern:
      "Belonging through bonds with the actual people — being able to be yourself with them — is a widely valued form of connection.",
  },
  'bti.exchange': {
    kb_entry: 'bti-sb-2',
    reference: 'Tönnies (1887); Blau (1964); Fiske (1992)',
    general_pattern:
      "Belonging you're aware of earning and keeping is common, especially at work or online; it's reliable and clear, but conditional.",
  },
  'bti.autonomous': {
    kb_entry: 'bti-sb-4',
    reference: 'Nguyen, Weinstein & Ryan (2022); Brewer (1991)',
    general_pattern:
      "Belonging that preserves your agency and the freedom to enter or leave is a valued stance — distinct from avoidance or aloofness.",
  },
};
