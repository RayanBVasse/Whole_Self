/**
 * BTI per-item provenance — educational notes shown after each answer via ↳ source toggle.
 *
 * All items: verbatim from the Bonding Tribes Index (Vasse, Belonging Beyond the Tribe).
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
  // ── Phase 1 — Fusion Tendency ──────────────────────────────────────────
  'BTI-F-01': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Fusion is marked by porous emotional boundaries — the sense that your people's distress is yours to solve, even when the situation isn't yours.`,
  },
  'BTI-F-02': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Fusion pattern often involves an internalised group standard that activates guilt or anxiety when personal choices diverge from group norms.`,
  },
  'BTI-F-03': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Hypervigilance to group needs — reading the room before being asked — is both a strength of the Fusion pattern and a sign of how deeply the self is organised around the group.`,
  },
  'BTI-F-04': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `When identity is structured <em>through</em> the group, physical distance can produce a felt loss of self — a characteristic cost of the Fusion pattern.`,
  },
  'BTI-F-05': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Fusion pattern's pull is often strongest when saying no would create conflict — leaving the individual caught between their needs and the group's.`,
  },
  'BTI-F-06': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Role-based self-description — defining oneself as daughter, colleague, or team member rather than through independent traits — is central to the Fusion pattern.`,
  },
  'BTI-F-07': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `When the self is fused with the group, independent pursuits can trigger a felt sense of betrayal — a sign of how thoroughly group membership organises identity.`,
  },
  'BTI-F-08': {
    construct: 'Fusion Tendency',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Proximity to the primary group may function as a felt condition of identity stability for people with a strong Fusion leaning.`,
  },

  // ── Phase 1 — Transactional Orientation ────────────────────────────────
  'BTI-T-09': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Transactional pattern involves ongoing performance awareness — tracking how one is received and calibrating accordingly to maintain standing.`,
  },
  'BTI-T-10': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `A sense of being "on" — performing rather than simply being — is characteristic of the Transactional pattern; the gap between presentation and interior experience is felt as effort.`,
  },
  'BTI-T-11': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Transactional pattern involves implicit exchange accounting: a sense of reciprocal obligation that, when out of balance, generates resentment.`,
  },
  'BTI-T-12': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `In the Transactional pattern, self-worth is often <em>contingent</em> — experienced as reflecting back what others confirm, rather than as an internal, stable resource.`,
  },
  'BTI-T-13': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Transactional pattern can produce high persona variability — distinct context-specific selves that don't cohere, because each is crafted for a specific audience.`,
  },
  'BTI-T-14': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Post-interaction review is common in the Transactional pattern — a sign that social situations are experienced as performances to be evaluated after the fact.`,
  },
  'BTI-T-15': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Transactional pattern links belonging to contribution — making rest feel like a relational risk, because acceptance is contingent on usefulness.`,
  },
  'BTI-T-16': {
    construct: 'Transactional Orientation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Adjusting opinions or presentation to match perceived expectations is a hallmark of the Transactional pattern's belonging-through-fitting strategy.`,
  },

  // ── Phase 1 — Organic Capacity ─────────────────────────────────────────
  'BTI-O-17': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Organic belonging is characterised by the <em>rarity</em> of relationships where the self needs no editing — this item locates whether such relationships exist.`,
  },
  'BTI-O-18': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `In Organic connection, disagreement doesn't threaten the relationship — the bond is based on who the people are, not on maintained harmony.`,
  },
  'BTI-O-19': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Reciprocal vulnerability — where both people can be raw without one becoming caretaker to the other — is a marker of Organic belonging.`,
  },
  'BTI-O-20': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Being <em>recognised</em> rather than <em>performed</em> is the core of the Organic pattern — close without merging, known without editing.`,
  },
  'BTI-O-21': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `In Organic connection, support flows without creating obligation — unlike the Transactional pattern, where receiving generates implicit debt.`,
  },
  'BTI-O-22': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Organic pattern includes a confidence in the relationship's robustness — that it holds during difficulty, not just during ease.`,
  },
  'BTI-O-23': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Natural reciprocity — giving and receiving without accounting — distinguishes Organic from Transactional connection.`,
  },
  'BTI-O-24': {
    construct: 'Organic Capacity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The capacity to be alone without experiencing it as abandonment is characteristic of secure-enough relational grounding, which the Organic pattern tends to support.`,
  },

  // ── Phase 1 — Sigma Autonomy ───────────────────────────────────────────
  'BTI-A-25': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The Autonomous/Sigma pattern involves a sense of self that is stable regardless of relational context — identity not borrowed from group membership or role.`,
  },
  'BTI-A-26': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `In the Autonomous pattern, solitude is chosen for restoration rather than used as a retreat from social failure — the distinction is crucial.`,
  },
  'BTI-A-27': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Deliberate, volitional connection is the hallmark of the Autonomous pattern — belonging as a preference, not a compulsion.`,
  },
  'BTI-A-28': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `The capacity to be fully present with others while retaining one's own groundedness — intimacy without fusion — is the Autonomous pattern's relational strength.`,
  },
  'BTI-A-29': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `High selectivity in the Autonomous pattern is not avoidance of intimacy but a management of relational energy — valued connection, carefully bounded.`,
  },
  'BTI-A-30': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Security without external confirmation — the capacity to hold the relationship in mind when contact is absent — characterises the Autonomous pattern.`,
  },
  'BTI-A-31': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Tolerance for being poorly understood or disapproved of is a cost the Autonomous pattern is willing to bear for the sake of self-direction.`,
  },
  'BTI-A-32': {
    construct: 'Sigma Autonomy',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Identity stability across both solitude and togetherness — self as extension, not source — is the defining feature of the Autonomous/Sigma pattern.`,
  },

  // ── Phase 2 — Bonding Mechanisms ──────────────────────────────────────
  'BTI-BM-43': {
    construct: 'Bonding Mechanism — Emotional Disclosure',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Emotional disclosure as a bonding channel — the path to closeness through shared vulnerability and emotional processing.`,
  },
  'BTI-BM-44': {
    construct: 'Bonding Mechanism — Collaborative Activity',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Collaborative activity as a bonding channel — closeness through building, solving, or creating together.`,
  },
  'BTI-BM-45': {
    construct: 'Bonding Mechanism — Intellectual Exchange',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Intellectual exchange as a bonding channel — deep conversation and shared exploration of ideas as a route to felt closeness.`,
  },
  'BTI-BM-46': {
    construct: 'Bonding Mechanism — Physical Presence',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Physical co-presence and co-regulation as a bonding channel — the closeness that comes from sustained time together, without necessarily needing words.`,
  },
  'BTI-BM-47': {
    construct: 'Bonding Mechanism — Playful Interaction',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Play and shared humour as a bonding channel — laughter and lightness as a genuine, underrated route to intimacy.`,
  },
  'BTI-BM-48': {
    construct: 'Bonding Mechanism — Ritual & Routine',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Shared ritual and routine as a bonding channel — the closeness that accumulates through repeated, predictable togetherness.`,
  },
  'BTI-BM-49': {
    construct: 'Bonding Mechanism — Mutual Support',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Mutual support during hardship as a bonding channel — the bond forged in difficulty, when showing up for each other matters most.`,
  },
  'BTI-BM-50': {
    construct: 'Bonding Mechanism — Aesthetic Resonance',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Aesthetic resonance as a bonding channel — being seen through a shared sense of beauty, taste, or meaning.`,
  },
  'BTI-BM-51': {
    construct: 'Bonding Mechanism — Narrative Co-creation',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Narrative co-creation as a bonding channel — shared history, inside references, and a jointly-authored story as the basis of closeness.`,
  },
  'BTI-BM-52': {
    construct: 'Bonding Mechanism — Physical Synchrony',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Physical synchrony as a bonding channel — the closeness that comes from moving together; rhythm as relational glue.`,
  },
  'BTI-BM-53': {
    construct: 'Bonding Mechanism — Digital Connection',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Digital connection as a bonding channel — sustained closeness through text, voice, and shared content across distance.`,
  },
  'BTI-BM-54': {
    construct: 'Bonding Mechanism — Spiritual Alignment',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Shared meaning, purpose, or transcendent experience as a bonding channel — closeness through a common frame for what matters.`,
  },

  // ── Phase 3 — Relational Capacity ─────────────────────────────────────
  'BTI-CAP-55': {
    construct: 'Relational Capacity — Bandwidth/Breadth',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Relational breadth capacity — the ability to carry a large number of close relationships simultaneously without depletion.`,
  },
  'BTI-CAP-56': {
    construct: 'Relational Capacity — Bandwidth/Depth',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Low breadth, high depth capacity — finding 2–3 close relationships the natural upper limit before additional connection becomes obligation.`,
  },
  'BTI-CAP-57': {
    construct: 'Relational Capacity — Emotional Depth',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Emotional depth capacity — the ability to sustain highly intimate, emotionally intensive connection without depletion.`,
  },
  'BTI-CAP-58': {
    construct: 'Relational Capacity — Intensity Threshold',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Low emotional-intensity preference — high-effort relational processing is depleting even with valued people; a capacity measure, not a character trait.`,
  },
  'BTI-CAP-59': {
    construct: 'Relational Capacity — Breadth Preference',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Breadth-oriented capacity — many lighter connections preferred over a few very deep ones; a different relational architecture, not a lesser one.`,
  },
  'BTI-CAP-60': {
    construct: 'Relational Capacity — Dyadic Preference',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Dyadic preference — one-on-one interaction as the natural relational format; group settings feel draining or superficial.`,
  },
  'BTI-CAP-61': {
    construct: 'Relational Capacity — Group Preference',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Group-oriented capacity — group settings as energising; dyadic interaction sometimes feeling too intense or claustrophobic.`,
  },
  'BTI-CAP-62': {
    construct: 'Relational Capacity — Format Flexibility',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Relational flexibility — neither format taxes the system; dyadic and group contexts are equally manageable.`,
  },
  'BTI-CAP-63': {
    construct: 'Relational Capacity — Recovery Need',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Recovery-oriented autonomy — substantial alone time needed after social interaction; intensity scales the recovery requirement.`,
  },
  'BTI-CAP-64': {
    construct: 'Relational Capacity — Recovery Need',
    source: 'Vasse, Belonging Beyond the Tribe',
    note: `Low recovery demand — social contact is energising rather than depleting; multiple consecutive social days do not require recovery time.`,
  },
};
