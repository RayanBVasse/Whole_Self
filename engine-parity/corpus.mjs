/**
 * Deterministic corpus for STI engine differential parity.
 *
 * Produces { answers, narrative } pairs covering the full Likert range, all
 * bands, both sub-profiles, and every cross-validation / follow-up branch.
 * Fully deterministic so the JS generator and the Python oracle see identical
 * inputs and results are reproducible across machines and CI.
 */

const ITEM_IDS = [
  'PWS1', 'PWS2', 'ESR1', 'ESR2', 'AOI1', 'AOI2', 'BS1', 'BS2', 'EC1', 'EC2',
  'SV1', 'SV2', 'SV3', 'SV4', 'SV5', 'SR1', 'SR2', 'SR3', 'SR4',
];

function answersFromValues(values) {
  const a = {};
  ITEM_IDS.forEach((id, i) => (a[id] = values[i]));
  return a;
}

/** Narratives spanning the cross-validation branches. */
const NARRATIVES = [
  // demo: convergent (rich solitude + positive affect)
  'Last weekend I spent two whole days alone in the house. I love the quiet. I sat with my own thoughts, did some reading, and felt calm and restored. The stillness was peaceful and I came out of it feeling clear and grounded, completely at ease on my own.',
  // demo: divergent (rich solitude + negative affect)
  'I was alone all weekend. The quiet got to me after a while. I felt restless and a bit lonely, kind of empty by the end. The silence felt hollow and I was on edge, anxious, missing people more than I expected.',
  // demo: low (short -> indeterminate)
  'It was fine I guess. Nothing much happened.',
  // mixed affect, rich solitude
  'I spent the evening alone in the quiet. Part of me felt calm and settled, part of me felt restless and a little lonely. The stillness was peaceful but also empty at times.',
  // solitude described, no affect words
  'I was on my own all day. I read a book, made some tea, tidied the house, and went for a walk in the quiet. I did some reflection and contemplation about work.',
  // positive affect, low solitude density
  'Work has been good lately and I felt glad and relaxed about the project, comfortable with the team.',
  // negative affect, low solitude density
  'It was a stressful week, I felt anxious and a bit sad, on edge about deadlines.',
  // empty narrative
  '',
  // rich positive, longer
  'For three days I retreated to a cabin by myself. The solitude was restorative. Every morning the silence felt peaceful and I came out of it recharged, content, and at ease. Time alone left me feeling renewed and grounded.',
  // rich negative, longer
  'A week alone in the flat and the loneliness crept in. The empty house felt hollow, I was restless and uneasy, agitated and trapped. The quiet that should have been peaceful just felt isolating and I ached for company.',
  // moderate, mixed, medium length
  'I took some time to myself this weekend. The quiet was calming at first, restful even, but by the end I felt a little lonely and restless, missing the noise of other people.',
];

export function buildCorpus() {
  const corpus = [];

  // 1) uniform answer sets (every item = k) × every narrative
  for (let k = 1; k <= 5; k++) {
    const ans = answersFromValues(Array(ITEM_IDS.length).fill(k));
    for (const narrative of NARRATIVES) corpus.push({ answers: ans, narrative });
  }

  // 2) deterministic varied answer sets × cycling narratives
  for (let s = 0; s < 48; s++) {
    const values = ITEM_IDS.map((_, i) => ((s * 7 + i * 3 + 1) % 5) + 1);
    const ans = answersFromValues(values);
    const narrative = NARRATIVES[(s * 5) % NARRATIVES.length];
    corpus.push({ answers: ans, narrative });
  }

  // 3) explicit demo answer sets paired with their demo narratives
  const core5 = { PWS1: 5, PWS2: 5, ESR1: 5, ESR2: 5, AOI1: 5, AOI2: 5, BS1: 5, BS2: 5, EC1: 5, EC2: 5 };
  const core2 = { PWS1: 2, PWS2: 2, ESR1: 2, ESR2: 2, AOI1: 2, AOI2: 2, BS1: 2, BS2: 2, EC1: 2, EC2: 2 };
  corpus.push({ answers: { ...core5, SV1: 5, SV2: 5, SV3: 4, SV4: 5, SV5: 1, SR1: 5, SR2: 5, SR3: 4, SR4: 1 }, narrative: NARRATIVES[0] });
  corpus.push({ answers: { ...core5, SV1: 4, SV2: 4, SV3: 4, SV4: 4, SV5: 2, SR1: 5, SR2: 4, SR3: 4, SR4: 2 }, narrative: NARRATIVES[1] });
  corpus.push({ answers: { ...core2, SV1: 2, SV2: 2, SV3: 2, SV4: 2, SV5: 4, SR1: 2, SR2: 2, SR3: 2, SR4: 4 }, narrative: NARRATIVES[2] });

  return corpus;
}
