/**
 * PRI deterministic narrative analysis — lexicon counting for
 * self_reflection and narrative_identity dimensions.
 *
 * Provides a self-contained fallback for /api/pri/diverge when
 * NARRATIVE_FLOW_URL is not configured. Output shape matches the upstream
 * /diverge contract so callers receive the same structure regardless of
 * which path ran.
 *
 * Phase 5 scope: self_reflection + narrative_identity only.
 * psychological_richness is not yet deterministic (deferred to Phase 6).
 *
 * Deterministic: no LLM, no external service. Lexicons are authored
 * constants — not generated at runtime.
 */

export const PRI_DIVERGENCE_THRESHOLD = 0.33;

// ── Shared types ────────────────────────────────────────────────────────────

export interface DivergePriResult {
  divergence: boolean;
  flags: string[];
  lexicon_hits: Record<string, number>;
  note: string;
}

// ── Lexicons ────────────────────────────────────────────────────────────────

/**
 * Self-Reflection & Insight dimension
 * Positive = productive inward turning that ARRIVES at understanding.
 * Negative = ruminative, circular inward turning that loops without resolution.
 */
const INSIGHT_LEXICON: string[] = [
  'realise', 'realize', 'realised', 'realized', 'understood', 'understand now',
  'insight', 'clarity', 'clear now', 'noticed', 'discovered', 'shifted',
  'makes sense', 'fell into place', 'clicked', 'arrived at', 'see now',
  'worked through', 'processed', 'came to understand', 'came to see',
  'recognise', 'recognize', 'recognised', 'recognized',
  'see it differently', 'learned', 'grasped', 'resolved', 'figured out',
  'landed on', 'see clearly', 'something shifted',
];

const RUMINATION_LEXICON: string[] = [
  'loop', 'looping', 'spiralling', 'spiraling', 'spinning',
  'stuck', 'going in circles', 'circles',
  'overthink', 'overthinking',
  "can't stop", 'cannot stop',
  'keep coming back', 'keep returning',
  'no answer', 'no resolution',
  'over and over', 'again and again',
  "can't figure", 'cannot figure',
  'going nowhere',
  'ruminate', 'ruminating',
  'obsess', 'obsessing',
  'same thoughts', 'round and round',
  'endless', 'unresolved', 'never resolve', 'never understand',
];

/**
 * Narrative Identity dimension
 * Positive = narrative coherence: life-as-story, meaning, trajectory.
 * Negative = narrative fragmentation: disconnected events, identity confusion.
 */
const COHERENCE_LEXICON: string[] = [
  'story', 'chapter', 'journey', 'path',
  'shaped me', 'shaped who', 'who i am', "who i've become", 'who i became',
  'turning point', 'led me', 'led to', 'because of', 'because of that',
  'looking back', 'make sense of', 'makes sense of',
  'thread', 'trajectory', 'became', 'understand why',
  'connected', 'narrative', 'meaning',
  'that experience made', 'part of my story',
  'i can see', 'i can trace', 'i can see now',
  'this is how', 'this is why',
];

const FRAGMENTATION_LEXICON: string[] = [
  'disconnected', 'random',
  "doesn't connect", "don't connect",
  'no thread', "doesn't make sense", "don't make sense",
  'no meaning', 'pieces', 'fragments',
  'who am i', 'no continuity', 'scattered',
  "don't know who i am", "don't know who i",
  "doesn't fit", "don't fit",
  'no pattern', 'no narrative', 'no coherence',
  'all over the place',
];

// ── Counting ─────────────────────────────────────────────────────────────────

function countPhrases(text: string, lexicon: string[]): { count: number; hits: Record<string, number> } {
  const low = ' ' + text.toLowerCase().replace(/[^a-z'\s]+/g, ' ').replace(/\s+/g, ' ') + ' ';
  let count = 0;
  const hits: Record<string, number> = {};
  for (const term of lexicon) {
    const needle = ' ' + term + ' ';
    let n = 0;
    let pos = low.indexOf(needle);
    while (pos !== -1) {
      n++;
      pos = low.indexOf(needle, pos + needle.length);
    }
    if (n) {
      count += n;
      hits[term] = n;
    }
  }
  return { count, hits };
}

// ── Per-dimension diverge ───────────────────────────────────────────────────

function divergeReflection(self_report_score: number, text: string): DivergePriResult {
  const insight    = countPhrases(text, INSIGHT_LEXICON);
  const rumination = countPhrases(text, RUMINATION_LEXICON);
  const totalHits  = insight.count + rumination.count;
  const lexicon_hits = { ...insight.hits, ...rumination.hits };

  if (totalHits < 2) {
    return { divergence: false, flags: [], lexicon_hits, note: '' };
  }

  // Rumination pattern — takes priority over simple score divergence.
  if (rumination.count > insight.count && rumination.count >= 2) {
    return {
      divergence: false,
      flags: ['rumination_over_reflection'],
      lexicon_hits,
      note: "What comes through in this account reads more like rumination than reflection — returning to the same ground without arriving. The two can look similar from the outside, but rumination circles while reflection moves.",
    };
  }

  // Score ↔ text divergence check.
  const textPositivity = insight.count / (insight.count + rumination.count);
  const diff = self_report_score - textPositivity;

  if (Math.abs(diff) <= PRI_DIVERGENCE_THRESHOLD) {
    return { divergence: false, flags: [], lexicon_hits, note: '' };
  }

  if (diff > 0) {
    return {
      divergence: true,
      flags: ['self_report_text_diverge'],
      lexicon_hits,
      note: "Your questionnaire scores self-reflection as active and productive — yet this account reads more like circling than arriving. Both can be true: the instrument captures a habitual tendency; this narrative captures a particular instance.",
    };
  }
  return {
    divergence: true,
    flags: ['self_report_text_diverge'],
    lexicon_hits,
    note: "Your questionnaire scores reflection more cautiously than this account suggests — the writing shows real movement toward understanding. You may underestimate how often you actually arrive somewhere.",
  };
}

function divergeNarrativeIdentity(self_report_score: number, text: string): DivergePriResult {
  const coherence      = countPhrases(text, COHERENCE_LEXICON);
  const fragmentation  = countPhrases(text, FRAGMENTATION_LEXICON);
  const totalHits      = coherence.count + fragmentation.count;
  const lexicon_hits   = { ...coherence.hits, ...fragmentation.hits };

  if (totalHits < 2) {
    return { divergence: false, flags: [], lexicon_hits, note: '' };
  }

  const textPositivity = coherence.count / (coherence.count + fragmentation.count);
  const diff = self_report_score - textPositivity;

  if (Math.abs(diff) <= PRI_DIVERGENCE_THRESHOLD) {
    return { divergence: false, flags: [], lexicon_hits, note: '' };
  }

  if (diff > 0) {
    return {
      divergence: true,
      flags: ['self_report_text_diverge'],
      lexicon_hits,
      note: "Your questionnaire suggests a strong narrative frame for your life, yet these stories read more disconnected in the telling. The questionnaire measures how you think of your story; the writing shows how it comes out.",
    };
  }
  return {
    divergence: true,
    flags: ['self_report_text_diverge'],
    lexicon_hits,
    note: "Your questionnaire suggests a looser narrative identity, yet these stories have more thread than the score alone suggests — the account shows a person who knows the shape of what happened to them.",
  };
}

// ── Main entry ───────────────────────────────────────────────────────────────

/**
 * Deterministic PRI diverge — currently covers self_reflection and
 * narrative_identity. Returns a null-note empty result for unsupported
 * dimensions (callers should 503 for those rather than calling this).
 */
export function divergePri(
  dimension: string,
  self_report_score: number,
  text: string,
): DivergePriResult {
  if (dimension === 'self_reflection')   return divergeReflection(self_report_score, text);
  if (dimension === 'narrative_identity') return divergeNarrativeIdentity(self_report_score, text);
  return { divergence: false, flags: ['unsupported_dimension'], lexicon_hits: {}, note: '' };
}
