/**
 * BTI per-item provenance — educational notes shown after each answer via ↳ source toggle.
 *
 * All items: author's own original statements (author IP); framework is author-proposed, anchored
 * in established literatures (see bti_items.json provenance.grounding).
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
  // ── Phase 1 — Category Belonging (Configuration: Fused) ──────────────
  'BTI-F-01': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Category/Fused belonging is marked by porous emotional boundaries — the sense that your people's distress is yours to solve, even when the situation isn't yours.`,
  },
  'BTI-F-02': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The Fused/Category pattern often involves an internalised group standard that activates guilt or anxiety when personal choices diverge from group norms.`,
  },
  'BTI-F-03': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Hypervigilance to group needs — reading the room before being asked — is both a strength of the Fused/Category pattern and a sign of how deeply the self is organised around the group.`,
  },
  'BTI-F-04': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `When identity is structured <em>through</em> the group, physical distance can produce a felt loss of self — a characteristic cost of the Fused/Category pattern.`,
  },
  'BTI-F-05': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The Fused/Category pattern's pull is often strongest when saying no would create conflict — leaving the individual caught between their needs and the group's.`,
  },
  'BTI-F-06': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Role-based self-description — defining oneself as daughter, colleague, or team member rather than through independent traits — is central to the Fused/Category pattern.`,
  },
  'BTI-F-07': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `When the identity is structured through the group, independent pursuits can trigger a felt sense of betrayal — a sign of how thoroughly group membership organises identity.`,
  },
  'BTI-F-08': {
    construct: 'Category Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Proximity to the primary group may function as a felt condition of identity stability for people with a strong Fused/Category leaning.`,
  },

  // ── Phase 1 — Exchange Belonging (Configuration: Transactional) ────────
  'BTI-T-09': {
    construct: 'Exchange Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The Exchange/Transactional pattern involves ongoing performance awareness — tracking how one is received and calibrating accordingly to maintain standing.`,
  },
  'BTI-T-10': {
    construct: 'Exchange Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `A sense of being "on" — performing rather than simply being — is characteristic of the Exchange/Transactional pattern; the gap between presentation and interior experience is felt as effort.`,
  },
  'BTI-T-11': {
    construct: 'Exchange Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The Exchange/Transactional pattern involves implicit exchange accounting: a sense of reciprocal obligation that, when out of balance, generates resentment.`,
  },
  'BTI-T-12': {
    construct: 'Exchange Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Exchange belonging becomes conditional when contribution is the primary currency — a sense of secure standing when performing, and of unsure footing when not.`,
  },
  'BTI-T-14': {
    construct: 'Exchange Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Post-interaction review is common in the Exchange/Transactional pattern — a sign that social situations are experienced as performances to be evaluated after the fact.`,
  },
  'BTI-T-15': {
    construct: 'Exchange Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The Exchange/Transactional pattern links belonging to contribution — making rest feel like a relational risk, because acceptance is contingent on usefulness.`,
  },
  'BTI-T-16': {
    construct: 'Exchange Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Adjusting opinions or presentation to match perceived expectations is a hallmark of the Exchange/Transactional pattern's belonging-through-fitting strategy.`,
  },

  // ── Phase 1 — Relational Belonging (Configuration: Communal) ──────────
  'BTI-O-17': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Communal/Relational belonging is characterised by the <em>rarity</em> of relationships where the self needs no editing — this item locates whether such relationships exist.`,
  },
  'BTI-O-18': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `In Communal/Relational connection, disagreement doesn't threaten the relationship — the bond is based on who the people are, not on maintained harmony.`,
  },
  'BTI-O-19': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Reciprocal vulnerability — where both people can be raw without one becoming caretaker to the other — is a marker of Communal/Relational belonging.`,
  },
  'BTI-O-20': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Being <em>recognised</em> rather than <em>performed</em> is the core of the Communal/Relational pattern — close without merging, known without editing.`,
  },
  'BTI-O-21': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `In Communal/Relational connection, support flows without creating obligation — unlike the Exchange/Transactional pattern, where receiving generates implicit debt.`,
  },
  'BTI-O-22': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Communal/Relational belonging includes a confidence in the relationship's robustness — that it holds during difficulty, not just during ease.`,
  },
  'BTI-O-23': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Natural reciprocity — giving and receiving without accounting — distinguishes Communal/Relational from Exchange/Transactional connection.`,
  },
  'BTI-O-24': {
    construct: 'Relational Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The capacity to be alone without experiencing it as abandonment is a quality the Communal/Relational pattern tends to support — knowing the relationship holds even in absence.`,
  },

  // ── Phase 1 — Autonomous Belonging (Configuration: Autonomous) ─────────
  'BTI-A-25': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `A stable sense of self independent of group or role is the core of the Autonomous pattern — a chosen, self-determined way of relating to the world, not a relational deficit (Nguyen, Weinstein & Ryan, 2022).`,
  },
  'BTI-A-26': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `In the Autonomous pattern, solitude is <em>chosen</em> for restoration — not a retreat from social failure or failed connection. This distinction between self-directed solitude and avoidant withdrawal is what Nguyen, Weinstein & Ryan (2022) establish as the defining feature of dispositional autonomy.`,
  },
  'BTI-A-27': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Deliberate, volitional connection is the hallmark of the Autonomous pattern — belonging as a preference, not a compulsion or a performance. This is a chosen relational stance, not withdrawal.`,
  },
  'BTI-A-28': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The capacity to be fully present with others while retaining one's own groundedness — intimacy without fusion — is the Autonomous pattern's relational strength. Full presence without merging is not avoidance; it is a distinct mode of connection.`,
  },
  'BTI-A-29': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `High selectivity in the Autonomous pattern is a management of relational energy and a reflection of valued, self-directed connection — not avoidance of intimacy or a relational deficit (Nguyen, Weinstein & Ryan, 2022).`,
  },
  'BTI-A-30': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `The ability to hold a relationship in mind when contact is absent, without needing constant validation to feel connected — a feature of the Autonomous pattern's internally-anchored, self-determined relational style.`,
  },
  'BTI-A-31': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Tolerance for being poorly understood or disapproved of — a cost the Autonomous pattern is willing to bear for the sake of self-direction and authentic living.`,
  },
  'BTI-A-32': {
    construct: 'Autonomous Belonging',
    source: 'Author IP — Beyond Tribes Index',
    note: `Identity stability across both solitude and togetherness — self as extension, not source — is the defining feature of the Autonomous pattern. This is not introversion or avoidance; it is a chosen, self-determined relational stance (Nguyen, Weinstein & Ryan, 2022).`,
  },

  // ── Phase 2 — Bonding Mechanisms ──────────────────────────────────────
  'BTI-BM-43': {
    construct: 'Bonding Mechanism — Emotional Disclosure',
    source: 'Author IP — Beyond Tribes Index',
    note: `Emotional disclosure as a bonding channel — the path to closeness through shared vulnerability and emotional processing.`,
  },
  'BTI-BM-44': {
    construct: 'Bonding Mechanism — Collaborative Activity',
    source: 'Author IP — Beyond Tribes Index',
    note: `Collaborative activity as a bonding channel — closeness through building, solving, or creating together.`,
  },
  'BTI-BM-45': {
    construct: 'Bonding Mechanism — Intellectual Exchange',
    source: 'Author IP — Beyond Tribes Index',
    note: `Intellectual exchange as a bonding channel — deep conversation and shared exploration of ideas as a route to felt closeness.`,
  },
  'BTI-BM-46': {
    construct: 'Bonding Mechanism — Physical Presence',
    source: 'Author IP — Beyond Tribes Index',
    note: `Physical co-presence and co-regulation as a bonding channel — the closeness that comes from sustained time together, without necessarily needing words.`,
  },
  'BTI-BM-47': {
    construct: 'Bonding Mechanism — Playful Interaction',
    source: 'Author IP — Beyond Tribes Index',
    note: `Play and shared humour as a bonding channel — laughter and lightness as a genuine, underrated route to intimacy.`,
  },
  'BTI-BM-48': {
    construct: 'Bonding Mechanism — Ritual & Routine',
    source: 'Author IP — Beyond Tribes Index',
    note: `Shared ritual and routine as a bonding channel — the closeness that accumulates through repeated, predictable togetherness.`,
  },
  'BTI-BM-49': {
    construct: 'Bonding Mechanism — Mutual Support',
    source: 'Author IP — Beyond Tribes Index',
    note: `Mutual support during hardship as a bonding channel — the bond forged in difficulty, when showing up for each other matters most.`,
  },
  'BTI-BM-50': {
    construct: 'Bonding Mechanism — Aesthetic Resonance',
    source: 'Author IP — Beyond Tribes Index',
    note: `Aesthetic resonance as a bonding channel — being seen through a shared sense of beauty, taste, or meaning.`,
  },
  'BTI-BM-51': {
    construct: 'Bonding Mechanism — Narrative Co-creation',
    source: 'Author IP — Beyond Tribes Index',
    note: `Narrative co-creation as a bonding channel — shared history, inside references, and a jointly-authored story as the basis of closeness.`,
  },
  'BTI-BM-52': {
    construct: 'Bonding Mechanism — Physical Synchrony',
    source: 'Author IP — Beyond Tribes Index',
    note: `Physical synchrony as a bonding channel — the closeness that comes from moving together; rhythm as relational glue.`,
  },
  'BTI-BM-53': {
    construct: 'Bonding Mechanism — Digital Connection',
    source: 'Author IP — Beyond Tribes Index',
    note: `Digital connection as a bonding channel — sustained closeness through text, voice, and shared content across distance.`,
  },
  'BTI-BM-54': {
    construct: 'Bonding Mechanism — Spiritual Alignment',
    source: 'Author IP — Beyond Tribes Index',
    note: `Shared meaning, purpose, or transcendent experience as a bonding channel — closeness through a common frame for what matters.`,
  },

  // ── Phase 3 — Relational Capacity ─────────────────────────────────────
  'BTI-CAP-55': {
    construct: 'Relational Capacity — Bandwidth/Breadth',
    source: 'Author IP — Beyond Tribes Index',
    note: `Relational breadth capacity — the ability to carry a large number of close relationships simultaneously without depletion.`,
  },
  'BTI-CAP-56': {
    construct: 'Relational Capacity — Bandwidth/Depth',
    source: 'Author IP — Beyond Tribes Index',
    note: `Low breadth, high depth capacity — finding 2–3 close relationships the natural upper limit before additional connection becomes obligation.`,
  },
  'BTI-CAP-57': {
    construct: 'Relational Capacity — Emotional Depth',
    source: 'Author IP — Beyond Tribes Index',
    note: `Emotional depth capacity — the ability to sustain highly intimate, emotionally intensive connection without depletion.`,
  },
  'BTI-CAP-58': {
    construct: 'Relational Capacity — Intensity Threshold',
    source: 'Author IP — Beyond Tribes Index',
    note: `Low emotional-intensity preference — high-effort relational processing is depleting even with valued people; a capacity measure, not a character trait.`,
  },
  'BTI-CAP-59': {
    construct: 'Relational Capacity — Breadth Preference',
    source: 'Author IP — Beyond Tribes Index',
    note: `Breadth-oriented capacity — many lighter connections preferred over a few very deep ones; a different relational architecture, not a lesser one.`,
  },
  'BTI-CAP-60': {
    construct: 'Relational Capacity — Dyadic Preference',
    source: 'Author IP — Beyond Tribes Index',
    note: `Dyadic preference — one-on-one interaction as the natural relational format; group settings feel draining or superficial.`,
  },
  'BTI-CAP-61': {
    construct: 'Relational Capacity — Group Preference',
    source: 'Author IP — Beyond Tribes Index',
    note: `Group-oriented capacity — group settings as energising; dyadic interaction sometimes feeling too intense or claustrophobic.`,
  },
  'BTI-CAP-62': {
    construct: 'Relational Capacity — Format Flexibility',
    source: 'Author IP — Beyond Tribes Index',
    note: `Relational flexibility — neither format taxes the system; dyadic and group contexts are equally manageable.`,
  },
  'BTI-CAP-63': {
    construct: 'Relational Capacity — Recovery Need',
    source: 'Author IP — Beyond Tribes Index',
    note: `Recovery-oriented autonomy — substantial alone time needed after social interaction; intensity scales the recovery requirement.`,
  },
  'BTI-CAP-64': {
    construct: 'Relational Capacity — Recovery Need',
    source: 'Author IP — Beyond Tribes Index',
    note: `Low recovery demand — social contact is energising rather than depleting; multiple consecutive social days do not require recovery time.`,
  },
};
