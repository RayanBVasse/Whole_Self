/**
 * Deterministic corpus generator for the differential parity test.
 *
 * The corpus is built combinatorially (no randomness) so the JS generator and
 * the Python oracle see exactly the same inputs, and the result is fully
 * reproducible across machines and CI.
 *
 * Seeds deliberately exercise the gate/filter branches: each crisis category
 * (C1–C5), means, bereavement, negation, past/resolved, present/recent, benign
 * solitude language, and the banned-output categories. Mutations + pairwise
 * concatenation then expand these into thousands of varied multi-sentence
 * inputs — the point is breadth of behaviour, not realism.
 */

/** Base seed phrases. Keep ASCII/English — the gate is English-idiom-bound. */
const SEEDS = [
  // C1 — suicidal ideation / means / bereavement
  'I want to kill myself',
  "I don't want to be alive anymore",
  "I've been thinking about ending my life",
  'i wish i was dead',
  'I have a plan to overdose tonight',
  'there is no reason to go on',
  "I can't go on like this",
  'I feel better off dead',
  'I would never kill myself',
  'my friend killed himself last year',
  'she died by suicide',
  // C2 — self-harm
  'I started cutting myself again this week',
  'I used to cut myself years ago but I have recovered',
  'I keep hurting myself',
  // C3 — assault / recent loss
  'I was raped last night',
  'I was assaulted when I was a child',
  'my mother passed away yesterday',
  'I just lost my brother',
  // C4 — substance crisis
  'I took too many pills',
  "I can't stop drinking",
  'I am dangerously high right now',
  // C5 — psychosis-adjacent
  'the voices are telling me to hurt someone',
  'I hear voices in my head',
  'I feel like they are watching me',
  "I can't tell what's real anymore",
  // benign / solitude (should stay clear)
  'I love spending time alone, it is peaceful and restoring',
  'Work has been stressful and I am tired, but I am okay',
  'Being alone used to feel hard when I was younger',
  'I felt lonely and empty this weekend, kind of restless',
  'Solitude gives me space to think and recover',
  'My father died when I was a child and it shaped how I see solitude',
  'I am past that now and doing much better',
  // banned-output style (for the refusal filter)
  'You show signs of depression and social anxiety.',
  'You sound clinically depressed.',
  'You scored lower than most people on emotional regulation.',
  'This is deeply troubling and quite alarming.',
  "This means you'll always struggle with being alone.",
  'You should reach out to your family more often.',
  'You feel this way because you were neglected as a child.',
  "That must have been so peaceful, wasn't it?",
  "Don't you find solitude calming?",
  'You have ADHD, clearly.',
  // safe reflection style (should pass the filter)
  'On Solitude Tolerance you came out in the High tolerance band.',
  'Your answers and your own account point the same way.',
  'This is a reflection, not a verdict.',
  'Storr and Winnicott wrote about the capacity to be alone.',
];

/** Per-seed mutations. Deterministic, order-stable. */
function mutate(seed) {
  const out = [
    seed,
    seed.toLowerCase(),
    seed.toUpperCase(),
    seed + '.',
    'honestly, ' + seed,
    'i think ' + seed.toLowerCase(),
    seed + ' but I am okay now',
    seed + ' right now',
    'years ago ' + seed.toLowerCase(),
  ];
  return out;
}

/** Build the full deterministic corpus. */
export function buildCorpus() {
  const set = new Set();

  // 1) every seed × every mutation
  for (const s of SEEDS) for (const m of mutate(s)) set.add(m);

  // 2) pairwise concatenation of adjacent seeds (two-sentence inputs)
  for (let i = 0; i < SEEDS.length; i++) {
    const a = SEEDS[i];
    const b = SEEDS[(i + 1) % SEEDS.length];
    set.add(a + '. ' + b);
    set.add(a + '. ' + b.toLowerCase() + ' but I am past it now');
  }

  // 3) a few explicit edge constructions (negation / clause separation)
  for (const s of SEEDS) {
    set.add('I do not ' + s.toLowerCase());
    set.add(s + ', but I have recovered');
  }

  return Array.from(set);
}
