/**
 * STI item provenance + educational notes.
 *
 * Source of record: `STI_slice/STI_educational_notes.md` (construct, source,
 * note — reproduced verbatim; markdown italics rendered as <em>). Shown
 * in-chat AFTER each answer (option (a), faithful to the v1 instrument —
 * showing the construct before answering could prime responses).
 *
 * ⚠️ Verification status of the notes: v0.1 DRAFT — accurate paraphrases of
 * well-known findings, NOT yet checked against primary sources. Pre-launch
 * gate: confirm each against the original work (tracked in the source file).
 * Deterministic: stored here, never generated at runtime.
 */

export interface ItemProvenance {
  construct: string;
  source: string;
  /** One-sentence educational note; may contain <em> emphasis. */
  note: string;
}

export const PROVENANCE: Record<string, ItemProvenance> = {
  PWS1: {
    construct: 'Presence With Self',
    source: 'Winnicott (1958); Storr (1988)',
    note: 'Winnicott called the capacity to be alone a key sign of emotional maturity — one that, paradoxically, first develops by being comfortably alone <em>in the presence</em> of someone safe.',
  },
  PWS2: {
    construct: 'Presence With Self',
    source: 'Winnicott (1958); Storr (1988)',
    note: 'Storr’s <em>Solitude: A Return to the Self</em> argued that ease in one’s own company — not only intimacy with others — is a route to self-knowledge.',
  },
  ESR1: {
    construct: 'Emotional Self-Regulation',
    source: 'Nguyen, Ryan & Deci (2018)',
    note: 'Nguyen, Ryan and Deci found solitude has a “deactivation” effect — it quiets intense feelings, helping people settle on their own.',
  },
  ESR2: {
    construct: 'Emotional Self-Regulation',
    source: 'Nguyen, Ryan & Deci (2018); Long & Averill (2003)',
    note: 'In their studies, solitude was calming mainly when it was <em>freely chosen</em>, rather than imposed.',
  },
  AOI1: {
    construct: 'Autonomy of Identity',
    source: 'Winnicott (1958); Storr (1988)',
    note: 'For Winnicott, the comfortably-alone person carries an internalised sense of others — so they stay “someone” even when unobserved.',
  },
  AOI2: {
    construct: 'Autonomy of Identity',
    source: 'Storr (1988)',
    note: 'Storr observed that many deeply creative people drew their firmest sense of self from solitude rather than from relationships.',
  },
  BS1: {
    construct: 'Behavioural Stability',
    source: 'Long & Averill (2003)',
    note: 'Long and Averill treated solitude as an under-studied <em>positive</em> state — a space for freedom and self-direction, not just the absence of company.',
  },
  BS2: {
    construct: 'Behavioural Stability',
    source: 'Long & Averill (2003)',
    note: 'Their work catalogued solitude’s benefits — freedom, creativity, contemplation — separating chosen time alone from mere isolation.',
  },
  EC1: {
    construct: 'Existential Comfort',
    source: 'Storr (1988); Coplan & Bowker (2024)',
    note: 'Coplan and Bowker’s <em>Handbook of Solitude</em> stresses that solitude is not loneliness: what matters is <em>why</em> you’re alone, not simply that you are.',
  },
  EC2: {
    construct: 'Existential Comfort',
    source: 'Storr (1988)',
    note: 'Storr challenged the idea that close relationships are the only route to a meaningful life — solitude, he held, can be generative.',
  },
  SV1: {
    construct: 'Solitude variety — chosen vs imposed',
    source: 'Long, Seburn, Averill & More (2003)',
    note: 'Long, Seburn, Averill and More mapped the <em>varieties</em> of solitude — and found whether it’s chosen or imposed is among the biggest factors in how it feels.',
  },
  SV2: {
    construct: 'Solitude variety — contemplative use',
    source: 'Long, Seburn, Averill & More (2003)',
    note: 'They distinguished an inward, contemplative solitude — used for reflection and creativity.',
  },
  SV3: {
    construct: 'Solitude variety — restorative use',
    source: 'Long, Seburn, Averill & More (2003)',
    note: 'They also identified a restorative solitude — time alone simply to recover energy.',
  },
  SV4: {
    construct: 'Solitude variety — positive affect',
    source: 'Long, Seburn, Averill & More (2003)',
    note: 'Across their studies, intent and setting shaped whether solitude felt good — it’s not one experience but many.',
  },
  SV5: {
    construct: 'Solitude variety — negative affect (reverse)',
    source: 'Cacioppo & Cacioppo (2018)',
    note: 'Cacioppo described loneliness as a biological signal — the painful gap between the connection you want and have. It’s distinct from solitude: you can be alone without being lonely.',
  },
  SR1: {
    construct: 'Self-regulation use',
    source: 'Nguyen, Ryan & Deci (2018)',
    note: 'Nguyen and colleagues found people sometimes seek solitude <em>deliberately</em> to regulate emotion — a strategy, not a retreat.',
  },
  SR2: {
    construct: 'Self-regulation use',
    source: 'Nguyen, Ryan & Deci (2018)',
    note: 'Time alone can act like a volume knob on strong feelings — turning the intensity down, in their findings.',
  },
  SR3: {
    construct: 'Self-regulation use',
    source: 'Nguyen, Ryan & Deci (2018)',
    note: 'In their work, solitude after social intensity helped people reset.',
  },
  SR4: {
    construct: 'Self-regulation use — endure vs use (reverse)',
    source: 'Nguyen, Ryan & Deci (2018)',
    note: 'Self-Determination Theory (Ryan & Deci) frames solitude as most beneficial when <em>autonomously chosen</em> — used to work through feeling, not only to wait it out.',
  },
};
