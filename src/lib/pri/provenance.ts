/**
 * PRI per-item provenance — educational notes shown after each answer via ↳ source toggle.
 *
 * Items are original statements inspired by the cited constructs; not verbatim
 * PRLQ, 5DC, SRIS, or NSI items.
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
  // ── Psychological Richness ─────────────────────────────────────────────
  'PRI-R-01': {
    construct: 'Psychological Richness — Variety',
    source: 'Oishi & Westgate (2022)',
    note: `Experiential variety — Oishi and Westgate's richness construct emphasises breadth of what one encounters; not just intensity but range.`,
  },
  'PRI-R-02': {
    construct: 'Psychological Richness — Novelty',
    source: 'Oishi & Westgate (2022)',
    note: `Novelty exposure — living in circumstances that regularly surprise; whether through choice, career, or circumstance, the unexpected as a daily condition.`,
  },
  'PRI-R-03': {
    construct: 'Psychological Richness — Novelty',
    source: 'Oishi & Westgate (2022)',
    note: `Active novelty-seeking — the motivated, volitional version of richness pursuit; choosing the unfamiliar when the familiar would be easier.`,
  },
  'PRI-R-04': {
    construct: 'Psychological Richness — Eventfulness',
    source: 'Oishi & Westgate (2022)',
    note: `Eventfulness as richness — a life that has contained turning points, breaks, and sharp changes; the structural complexity of a life lived.`,
  },
  'PRI-R-05': {
    construct: 'Psychological Richness — Perspective Change',
    source: 'Oishi & Westgate (2022)',
    note: `Perspective-changing experience — Oishi and Westgate's criterion that a rich life doesn't just accumulate events but <em>changes the lens</em> through which events are seen.`,
  },
  'PRI-R-06': {
    construct: 'Psychological Richness — Eventfulness',
    source: 'Oishi & Westgate (2022)',
    note: `Self-narrative richness — the felt texture of one's life story as full of things happening, rather than as a stable background.`,
  },
  'PRI-R-07': {
    construct: 'Psychological Richness — Routine (reverse)',
    source: 'Oishi & Westgate (2022)',
    note: `Routine preference is the low end of richness orientation — a different relationship to novelty and stability, not a deficit.`,
  },
  'PRI-R-08': {
    construct: 'Psychological Richness — Interest',
    source: 'Oishi & Westgate (2022)',
    note: `Richness through attention — the capacity to find the unusual in the usual; richness as a perceptual orientation, not only as circumstance.`,
  },
  'PRI-R-09': {
    construct: 'Psychological Richness — Unusualness',
    source: 'Oishi & Westgate (2022)',
    note: `Biographical unusualness — the accumulation of experiences that diverge from the common path.`,
  },
  'PRI-R-10': {
    construct: 'Psychological Richness — Variety',
    source: 'Oishi & Westgate (2022)',
    note: `Cross-contextual exposure — breadth of cultural, social, or experiential range as a dimension of psychological richness.`,
  },
  'PRI-R-11': {
    construct: 'Psychological Richness — Perspective Change',
    source: 'Oishi & Westgate (2022)',
    note: `Transformative responsiveness — the degree to which experiences register and change the person, not just pass through.`,
  },
  'PRI-R-12': {
    construct: 'Psychological Richness — Novelty',
    source: 'Oishi & Westgate (2022)',
    note: `Richness-seeking temperament — the dispositional pull toward the unfamiliar as a source of interest and life texture.`,
  },
  'PRI-R-13': {
    construct: 'Psychological Richness — Interest',
    source: 'Oishi & Westgate (2022)',
    note: `Active richness orientation — moving through the world with attention tuned to what is odd, unexpected, or out of the ordinary.`,
  },
  'PRI-R-14': {
    construct: 'Psychological Richness — Interest',
    source: 'Oishi & Westgate (2022)',
    note: `Richness as orthogonal to happiness — one of Oishi and Westgate's key findings: the <em>interesting</em> life is a distinct good, not a substitute for comfort.`,
  },
  'PRI-R-15': {
    construct: 'Psychological Richness — Unusualness',
    source: 'Oishi & Westgate (2022)',
    note: `Narrative richness — the accumulation of biographical material that doesn't fit the standard story.`,
  },
  'PRI-R-16': {
    construct: 'Psychological Richness — Vividness',
    source: 'Oishi & Westgate (2022)',
    note: `Memory organised by intensity rather than valence — the rich life is remembered for how fully present it was, not only for how pleasant.`,
  },
  'PRI-R-17': {
    construct: 'Psychological Richness — Monotony (reverse)',
    source: 'Oishi & Westgate (2022)',
    note: `Monotony is the absence of richness-generating variety — the low end of the richness spectrum, reversed here.`,
  },
  'PRI-R-18': {
    construct: 'Psychological Richness — Value',
    source: 'Oishi & Westgate (2022)',
    note: `Richness as an explicit value — choosing interest over comfort as a life orientation, making the tradeoff consciously.`,
  },

  // ── Curiosity ──────────────────────────────────────────────────────────
  'PRI-C-19': {
    construct: 'Curiosity — Joyous Exploration',
    source: 'Kashdan, Stiksma, Disabato et al. (2018)',
    note: `Joyous exploration — Kashdan et al.'s first curiosity flavour; the delight of discovery for its own sake.`,
  },
  'PRI-C-20': {
    construct: 'Curiosity — Joyous Exploration',
    source: 'Kashdan et al. (2018)',
    note: `Intrinsic learning pleasure — the enjoyment of ideas as an end, not a means; the core of joyous exploration.`,
  },
  'PRI-C-21': {
    construct: 'Curiosity — Joyous Exploration',
    source: 'Kashdan et al. (2018)',
    note: `Growth through learning — the felt satisfaction of a worldview that has widened or deepened through new discovery.`,
  },
  'PRI-C-22': {
    construct: 'Curiosity — Joyous Exploration (reverse)',
    source: 'Kashdan et al. (2018)',
    note: `Low joyous exploration — curiosity as instrumental only, not as an independent motivator of exploration.`,
  },
  'PRI-C-23': {
    construct: 'Curiosity — Deprivation Sensitivity',
    source: 'Kashdan et al. (2018)',
    note: `Deprivation sensitivity — Kashdan et al.'s second curiosity flavour; the itch of an unresolved gap in knowledge.`,
  },
  'PRI-C-24': {
    construct: 'Curiosity — Deprivation Sensitivity',
    source: 'Kashdan et al. (2018)',
    note: `Gap-closure motivation — the discomfort of not knowing, driving search and learning.`,
  },
  'PRI-C-25': {
    construct: 'Curiosity — Deprivation Sensitivity',
    source: 'Kashdan et al. (2018)',
    note: `Persistence through frustration — deprivation sensitivity in action; the gap is worth the effort to close.`,
  },
  'PRI-C-26': {
    construct: 'Curiosity — Deprivation Sensitivity',
    source: 'Kashdan et al. (2018)',
    note: `Mechanism curiosity — the specific pull toward understanding <em>how</em> things operate, not just what they are.`,
  },
  'PRI-C-27': {
    construct: 'Curiosity — Stress Tolerance',
    source: 'Kashdan et al. (2018)',
    note: `Stress tolerance — Kashdan et al.'s third flavour; the ability to remain in contact with the new even when it produces discomfort.`,
  },
  'PRI-C-28': {
    construct: 'Curiosity — Stress Tolerance (reverse)',
    source: 'Kashdan et al. (2018)',
    note: `Anxiety as exploration-blocker — low stress tolerance; the unfamiliar triggers withdrawal rather than approach.`,
  },
  'PRI-C-29': {
    construct: 'Curiosity — Stress Tolerance',
    source: 'Kashdan et al. (2018)',
    note: `Tolerated uncertainty — knowledge-seeking that continues even when the path isn't yet clear.`,
  },
  'PRI-C-30': {
    construct: 'Curiosity — Stress Tolerance',
    source: 'Kashdan et al. (2018)',
    note: `Active engagement despite discomfort — stress tolerance as a behavioural posture, not just a felt state.`,
  },
  'PRI-C-31': {
    construct: 'Curiosity — Social Curiosity',
    source: 'Kashdan et al. (2018)',
    note: `Social curiosity — Kashdan et al.'s fourth flavour; genuine interest in other people's inner lives as a driver of closeness and understanding.`,
  },
  'PRI-C-32': {
    construct: 'Curiosity — Social Curiosity',
    source: 'Kashdan et al. (2018)',
    note: `Interest in biographical particulars — social curiosity as the appetite for others' histories and stories.`,
  },
  'PRI-C-33': {
    construct: 'Curiosity — Social Curiosity',
    source: 'Kashdan et al. (2018)',
    note: `Wondering at the reasons behind people's actions — the analytical dimension of social curiosity.`,
  },
  'PRI-C-34': {
    construct: 'Curiosity — Social Curiosity (reverse)',
    source: 'Kashdan et al. (2018)',
    note: `Low social curiosity — indifference to other people's inner experience; a different orientation of curiosity, not a character flaw.`,
  },
  'PRI-C-35': {
    construct: 'Curiosity — Thrill-Seeking',
    source: 'Kashdan et al. (2018)',
    note: `Thrill-seeking — Kashdan et al.'s fifth flavour; the pull toward high-intensity, high-stakes experience as a form of aliveness.`,
  },
  'PRI-C-36': {
    construct: 'Curiosity — Thrill-Seeking',
    source: 'Kashdan et al. (2018)',
    note: `Risk-intensity preference — the willingness to accept increased risk for the quality of the exhilarating experience.`,
  },
  'PRI-C-37': {
    construct: 'Curiosity — Thrill-Seeking',
    source: 'Kashdan et al. (2018)',
    note: `Thrill-seeking orientation — drawn to unpredictability and high stakes as desirable features of experience.`,
  },
  'PRI-C-38': {
    construct: 'Curiosity — Thrill-Seeking (reverse)',
    source: 'Kashdan et al. (2018)',
    note: `Low thrill-seeking — the preference for calm and predictability; a different relationship to risk, not a deficit.`,
  },

  // ── Self-Reflection & Insight ──────────────────────────────────────────
  'PRI-S-39': {
    construct: 'Self-Reflection',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Self-reflection — Grant et al.'s first construct; the habitual inward turn toward one's own mental and emotional processes.`,
  },
  'PRI-S-40': {
    construct: 'Self-Reflection',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Causal self-reflection — attending not just to one's states but to their sources; the analytical dimension of self-examination.`,
  },
  'PRI-S-41': {
    construct: 'Self-Reflection',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Intentional self-reflection — reflection as a deliberate, valued practice rather than a spontaneous occurrence.`,
  },
  'PRI-S-42': {
    construct: 'Self-Reflection (reverse)',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Low self-reflection — not attending inwardly; whether through lack of interest, time, or orientation toward the external.`,
  },
  'PRI-S-43': {
    construct: 'Self-Reflection',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Self-understanding as a project — the motivated, ongoing effort to know oneself, treated as a serious goal.`,
  },
  'PRI-S-44': {
    construct: 'Self-Reflection',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Retrospective self-reflection — revisiting the past not to ruminate but to extract learning; a learning orientation applied to one's own history.`,
  },
  'PRI-S-45': {
    construct: 'Self-Reflection',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Value placed on self-knowledge — treating inner-life examination as a legitimate and valuable use of time and attention.`,
  },
  'PRI-S-46': {
    construct: 'Self-Reflection (reverse)',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Avoidance of self-analysis — whether through discomfort, temperament, or low interest in the inner world; reversed here.`,
  },
  'PRI-S-47': {
    construct: 'Self-Insight',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Emotional insight — Grant et al.'s second construct; not just examining the self but <em>arriving at understanding</em> of what one finds.`,
  },
  'PRI-S-48': {
    construct: 'Self-Insight',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Decision-level insight — clarity about the motivations driving one's choices, not just the choices themselves.`,
  },
  'PRI-S-49': {
    construct: 'Self-Insight (reverse)',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Low insight — emotional opacity; feelings exist but their sources are not accessible through self-examination.`,
  },
  'PRI-S-50': {
    construct: 'Self-Insight',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Reaction-level insight — the ability to understand why one responds as one does, in real time or shortly after.`,
  },
  'PRI-S-51': {
    construct: 'Self-Insight (reverse)',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Want-level opacity — uncertainty about one's own desires and preferences; may co-exist with high self-reflection.`,
  },
  'PRI-S-52': {
    construct: 'Self-Insight',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Self-concept clarity — the felt coherence and definiteness of one's self-understanding; distinct from the accuracy of that understanding.`,
  },
  'PRI-S-53': {
    construct: 'Self-Insight',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Affect-source tracking — knowing what changed one's emotional state; a granular form of insight.`,
  },
  'PRI-S-54': {
    construct: 'Self-Insight (reverse)',
    source: 'Grant, Franklin & Langford (2002)',
    note: `Behaviour opacity — the experience of one's own actions as not fully intelligible, even after self-examination.`,
  },

  // ── Narrative Identity ─────────────────────────────────────────────────
  'PRI-N-55': {
    construct: 'Narrative Identity — Agency',
    source: 'McAdams & McLean (2013); McLean et al. (2020)',
    note: `Narrative agency — McAdams's theme of agentic self-authorship; the life story in which the protagonist makes things happen.`,
  },
  'PRI-N-56': {
    construct: 'Narrative Identity — Agency',
    source: 'McAdams & McLean (2013)',
    note: `Perceived personal causation — the retrospective sense that one's own choices have been the main drivers of life's major events.`,
  },
  'PRI-N-57': {
    construct: 'Narrative Identity — Agency (reverse)',
    source: 'McAdams & McLean (2013)',
    note: `Narrative passivity — the life story told from the receiving end; the protagonist acted upon rather than acting.`,
  },
  'PRI-N-58': {
    construct: 'Narrative Identity — Communion',
    source: 'McAdams & McLean (2013)',
    note: `Narrative communion — McAdams's theme of love, friendship, and care as the central thread; relationships as the story's heart.`,
  },
  'PRI-N-59': {
    construct: 'Narrative Identity — Communion',
    source: 'McAdams & McLean (2013)',
    note: `Communion orientation — the life story understood as fundamentally relational; connection as the continuous motif.`,
  },
  'PRI-N-60': {
    construct: 'Narrative Identity — Communion',
    source: 'McAdams & McLean (2013)',
    note: `Identity-through-communion — the self defined by its most intimate bonds; the relational core of identity.`,
  },
  'PRI-N-61': {
    construct: 'Narrative Identity — Redemption',
    source: 'McAdams et al. (2001); McAdams & McLean (2013)',
    note: `Narrative redemption — McAdams's sequence in which negative turns toward positive; associated with well-being in life-story research.`,
  },
  'PRI-N-62': {
    construct: 'Narrative Identity — Redemption',
    source: 'McAdams et al. (2001)',
    note: `Meaning-making from adversity — the capacity to extract value or growth from even the most difficult experiences.`,
  },
  'PRI-N-63': {
    construct: 'Narrative Identity — Contamination (reverse)',
    source: 'McAdams et al. (2001)',
    note: `Contamination sequence — the narrative arc in which positive slides toward negative; associated with distress in life-story research.`,
  },
  'PRI-N-64': {
    construct: 'Narrative Identity — Meaning-Making',
    source: 'McAdams & McLean (2013); McLean et al. (2020)',
    note: `Meaning-making through lesson extraction — treating experience as a teacher; the narrative identity's integrative function.`,
  },
  'PRI-N-65': {
    construct: 'Narrative Identity — Meaning-Making',
    source: 'McAdams & McLean (2013)',
    note: `Self-directed meaning-making — drawing lessons about the self, not just about the world, from what has happened.`,
  },
  'PRI-N-66': {
    construct: 'Narrative Identity — Meaning-Making (reverse)',
    source: 'McAdams & McLean (2013)',
    note: `Low narrative meaning-making — experience accumulates without the interpretive frame of meaning; a different relationship to events, neither good nor bad.`,
  },
  'PRI-N-67': {
    construct: 'Narrative Identity — Coherence',
    source: 'McLean et al. (2020)',
    note: `Narrative coherence — McLean et al.'s construct; the life story hangs together, one chapter following logically from another.`,
  },
  'PRI-N-68': {
    construct: 'Narrative Identity — Coherence',
    source: 'McAdams & McLean (2013)',
    note: `Narrative continuity of self — the felt persistence of personal identity across time, even as circumstances and roles have changed.`,
  },
  'PRI-N-69': {
    construct: 'Narrative Identity — Coherence',
    source: 'McLean et al. (2020)',
    note: `Temporal integration — the capacity to hold past, present, and future as a single coherent arc rather than disconnected phases.`,
  },
  'PRI-N-70': {
    construct: 'Narrative Identity — Coherence (reverse)',
    source: 'McLean et al. (2020)',
    note: `Narrative fragmentation — life as a series of unconnected events rather than an intelligible story; the opposite of coherence.`,
  },
  'PRI-N-71': {
    construct: 'Narrative Identity — Coherence',
    source: 'McAdams & McLean (2013)',
    note: `Origin narrative — the ability to narrate one's becoming; knowing and being able to articulate the through-line of one's development.`,
  },

  // ── Emotional Granularity ──────────────────────────────────────────────
  'PRI-EG-72': {
    construct: 'Emotional Granularity / Emotion Differentiation',
    source: 'Barrett, Gross, Christensen & Benvenuto (2001)',
    note: `Emotional granularity — Barrett et al.'s construct; the capacity to distinguish one's own emotional states with precision rather than as undifferentiated valence.`,
  },
  'PRI-EG-73': {
    construct: 'Emotional Granularity / Emotion Differentiation',
    source: 'Barrett, Gross, Christensen & Benvenuto (2001)',
    note: `Fine-grained emotion discrimination — noticing distinctions within a family of similar feelings; the core perceptual skill underlying emotional granularity.`,
  },
  'PRI-EG-74': {
    construct: 'Emotional Granularity / Emotion Differentiation (reverse)',
    source: 'Barrett, Gross, Christensen & Benvenuto (2001)',
    note: `Low granularity under negative affect — difficulty identifying the specific nature of distress; the reverse end of the emotion-differentiation spectrum.`,
  },
  'PRI-EG-75': {
    construct: 'Emotional Granularity / Emotion Differentiation (reverse)',
    source: 'Barrett, Gross, Christensen & Benvenuto (2001)',
    note: `Undifferentiated affective experience — feelings arriving as a blurred whole rather than distinct labelled states; reversed here.`,
  },
  'PRI-EG-76': {
    construct: 'Emotional Granularity / Emotion Differentiation',
    source: 'Barrett, Gross, Christensen & Benvenuto (2001)',
    note: `Emotion vocabulary breadth — a wide, precise lexicon for internal states is both a marker and a driver of higher emotional granularity.`,
  },
};
