/**
 * CCI per-item provenance — educational notes shown after each answer via ↳ source toggle.
 *
 * Items are original statements inspired by the cited constructs; not verbatim
 * Singelis SCS, Triandis INDCOL, Berry VIA, or Benet-Martínez BII.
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
  // ── Section 1 — Cultural Self-Orientation ─────────────────────────────
  // Independent self-construal
  'CCI-IND-01': {
    construct: 'Independent Self-Construal',
    source: 'Markus & Kitayama (1991); Singelis (1994)',
    note: `Markus and Kitayama's independent self is <em>bounded and distinct</em> — defined by its own traits and preferences rather than by group membership.`,
  },
  'CCI-IND-02': {
    construct: 'Independent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Independent-self cultures prioritise individual agency; the degree to which personal goals take precedence over collective expectation is a core marker.`,
  },
  'CCI-IND-03': {
    construct: 'Independent Self-Construal',
    source: 'Markus & Kitayama (1991); Singelis (1994)',
    note: `Autonomous decision-making — preferring one's own judgement over deference to others — is a behavioural signature of the independent self-construal.`,
  },
  'CCI-IND-04': {
    construct: 'Independent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Valuing uniqueness — standing apart as a positive good — reflects the independent self's emphasis on the person as a distinct entity.`,
  },
  'CCI-IND-05': {
    construct: 'Independent Self-Construal',
    source: 'Singelis (1994)',
    note: `Self-reliance is a dispositional expression of the independent-self frame — the preference for managing without group support.`,
  },
  'CCI-IND-06': {
    construct: 'Independent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Placing personal life goals over the group's wishes for you is the furthest reach of the independent self-construal in this item bank.`,
  },

  // Interdependent self-construal
  'CCI-INT-07': {
    construct: 'Interdependent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Markus and Kitayama's interdependent self is defined from the outside in — through roles and relationships, not personal attributes.`,
  },
  'CCI-INT-08': {
    construct: 'Interdependent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Duty and collective obligation as a felt motivating force is characteristic of the interdependent self when group and personal interests diverge.`,
  },
  'CCI-INT-09': {
    construct: 'Interdependent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Harmony-maintenance as a value — the interdependent self suppresses personal expression to protect the group's cohesion.`,
  },
  'CCI-INT-10': {
    construct: 'Interdependent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Role-based self-definition: the interdependent self answers "who am I?" with relationship roles rather than with personal traits.`,
  },
  'CCI-INT-11': {
    construct: 'Interdependent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Emotional enmeshment with the group — others' states reverberating as one's own — is part of the interdependent self's social orientation.`,
  },
  'CCI-INT-12': {
    construct: 'Interdependent Self-Construal',
    source: 'Markus & Kitayama (1991)',
    note: `Fitting in — conformity to group norms — as the natural relational default of the interdependent self-orientation.`,
  },

  // Vertical orientation
  'CCI-VER-13': {
    construct: 'Vertical Orientation',
    source: 'Triandis (1995); Triandis & Gelfand (1998)',
    note: `Triandis's vertical dimension adds a hierarchy axis to collectivism — deference to elders and authority as a positively valued social structure.`,
  },
  'CCI-VER-14': {
    construct: 'Vertical Orientation',
    source: 'Triandis (1995)',
    note: `Respect for rank and seniority as a value — the vertical dimension's affirmative form: hierarchy is not just accepted but prized.`,
  },
  'CCI-VER-15': {
    construct: 'Vertical Orientation',
    source: 'Triandis (1995); Triandis & Gelfand (1998)',
    note: `Vertical collectivist sacrifice — obligation to family that runs to real personal cost; hierarchy and duty combined.`,
  },
  'CCI-VER-16': {
    construct: 'Vertical Orientation',
    source: 'Triandis & Gelfand (1998)',
    note: `Vertical individualism — the competitive achievement orientation where status differentiation is valued; contrasts with horizontal individualism's sameness emphasis.`,
  },
  'CCI-VER-17': {
    construct: 'Vertical Orientation',
    source: 'Triandis (1995)',
    note: `Willingness to question authority signals a <em>horizontal</em> orientation; reversed here, it measures the vertical disposition through its negation.`,
  },
  'CCI-VER-18': {
    construct: 'Vertical Orientation',
    source: 'Triandis (1995)',
    note: `A commitment to fundamental equality is the horizontal dimension; reversed here, it marks the absence of strong vertical orientation.`,
  },

  // Harmony & face
  'CCI-HAR-19': {
    construct: 'Harmony / Face',
    source: 'Hall (1976); Ting-Toomey (1988)',
    note: `High-context communication — disagreement managed indirectly to protect group harmony and face, as Hall described in high-context cultures.`,
  },
  'CCI-HAR-20': {
    construct: 'Harmony / Face',
    source: 'Ting-Toomey (1988)',
    note: `Face-work — managing one's own and others' social standing through careful linguistic choices — is central to Ting-Toomey's face-negotiation theory.`,
  },
  'CCI-HAR-21': {
    construct: 'Harmony / Face',
    source: 'Hall (1976); Ting-Toomey (1988)',
    note: `Prioritising harmony over frankness is a value orientation — not mere politeness — in high-context and face-sensitive cultural settings.`,
  },
  'CCI-HAR-22': {
    construct: 'Harmony / Face',
    source: 'Hall (1976)',
    note: `Low-context, direct communication as a positive value — reversed here to capture the harmony/face orientation in its absence.`,
  },
  'CCI-HAR-23': {
    construct: 'Harmony / Face',
    source: 'Hall (1976)',
    note: `The expectation that meaning is carried <em>implicitly</em> — and that receivers are responsible for reading it — is the essence of high-context communication.`,
  },
  'CCI-HAR-24': {
    construct: 'Harmony / Face',
    source: 'Ting-Toomey (1988)',
    note: `Visceral discomfort at causing public loss of face is a direct indicator of face and harmony as governing values.`,
  },

  // ── Section 2 — Multicultural Navigation (conditional) ────────────────
  // Heritage maintenance
  'CCI-HER-25': {
    construct: 'Heritage Maintenance',
    source: 'Berry (1997)',
    note: `Berry's heritage-maintenance dimension — the active retention of heritage culture, language, and customs — one pole of the bidimensional acculturation model.`,
  },
  'CCI-HER-26': {
    construct: 'Heritage Maintenance',
    source: 'Berry (1997)',
    note: `Heritage culture as something to be passed on — the intergenerational continuity dimension of active heritage maintenance.`,
  },
  'CCI-HER-27': {
    construct: 'Heritage Maintenance',
    source: 'Berry (1997)',
    note: `Gradual disconnection from heritage culture is the reverse of active maintenance — included to capture the full range of the dimension.`,
  },
  'CCI-HER-28': {
    construct: 'Heritage Maintenance',
    source: 'Berry (1997)',
    note: `Heritage culture as present in the lived everyday rather than only in ceremonial occasions — the depth of active maintenance.`,
  },

  // Host engagement
  'CCI-HOS-29': {
    construct: 'Host-Culture Engagement',
    source: 'Berry (1997)',
    note: `Berry's host-culture engagement dimension — the degree to which the surrounding culture's customs and practices have been adopted.`,
  },
  'CCI-HOS-30': {
    construct: 'Host-Culture Engagement',
    source: 'Berry (1997)',
    note: `Felt ease and comfort within the surrounding culture — engagement as an orientation, not just a behavioural checklist.`,
  },
  'CCI-HOS-31': {
    construct: 'Host-Culture Engagement',
    source: 'Berry (1997)',
    note: `Keeping the surrounding culture at arm's length is the separation strategy in Berry's model; reversed here to measure the engagement pole.`,
  },
  'CCI-HOS-32': {
    construct: 'Host-Culture Engagement',
    source: 'Berry (1997)',
    note: `Cultural fluency within the surrounding culture — the behavioural ease that comes with high host engagement.`,
  },

  // Bicultural identity integration
  'CCI-BII-33': {
    construct: 'Bicultural Identity Integration',
    source: 'Benet-Martínez & Haritatos (2005)',
    note: `High Bicultural Identity Integration (BII) — cultural identities experienced as harmonious and blended rather than compartmentalised or competing.`,
  },
  'CCI-BII-34': {
    construct: 'Bicultural Identity Integration',
    source: 'Benet-Martínez & Haritatos (2005)',
    note: `Full self-expression across cultural worlds — the high-BII experience of not needing to be a different person in each setting.`,
  },
  'CCI-BII-35': {
    construct: 'Bicultural Identity Integration',
    source: 'Benet-Martínez & Haritatos (2005)',
    note: `Cultural tension within the self is the low-BII experience — cultures felt as conflicting rather than complementary; a common, recognised experience, not a deficit.`,
  },
  'CCI-BII-36': {
    construct: 'Bicultural Identity Integration',
    source: 'Benet-Martínez & Haritatos (2005)',
    note: `Liminality — feeling at the margins of multiple cultures, fully at home in none — is a common and well-documented bicultural experience.`,
  },
  'CCI-BII-37': {
    construct: 'Bicultural Identity Integration',
    source: 'Benet-Martínez & Haritatos (2005)',
    note: `Viewing biculturalism as a resource rather than a burden is associated with higher BII and with well-being in this population.`,
  },

  // Frame switching
  'CCI-FRM-38': {
    construct: 'Cultural Frame-Switching',
    source: 'Hong, Morris, Chiu & Benet-Martínez (2000)',
    note: `Cultural frame-switching — the behavioural shift between cultural repertoires in response to contextual cues — as documented by Hong and colleagues.`,
  },
  'CCI-FRM-39': {
    construct: 'Cultural Frame-Switching',
    source: 'Hong, Morris, Chiu & Benet-Martínez (2000)',
    note: `Ease of cultural code-switching signals well-established dual repertoires — the shift is fluent rather than effortful.`,
  },
  'CCI-FRM-40': {
    construct: 'Cultural Belonging Anchor',
    source: 'Berry (1997)',
    note: `A cultural belonging anchor — having at least one cultural world that feels fully like home — whatever complexity exists elsewhere.`,
  },
  'CCI-FRM-41': {
    construct: 'Cultural Homelessness',
    source: 'Berry (1997); Benet-Martínez & Haritatos (2005)',
    note: `Partial membership in multiple settings without full belonging in any — related to, but distinct from, low BII.`,
  },
  'CCI-FRM-42': {
    construct: 'Cultural Frame-Switching',
    source: 'Hong, Morris, Chiu & Benet-Martínez (2000)',
    note: `Perspective-taking across cultural frames — the ability to understand a situation as interpreted through different cultural lenses — is a documented skill of biculturals.`,
  },
};
