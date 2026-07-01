/**
 * The Text Lens — deterministic, client-side psycholinguistic read-out.
 *
 * Every tile here counts against a pinned, versioned word list (wordlists.json)
 * or computes a structural statistic (sentence-length variation). No LLM, no
 * network call, no storage — the whole thing runs in the browser on whatever
 * text is currently in the box.
 *
 * Guardrails (mirror the Walls — see HANDOFF_MrCode_TextLens_Sandbox_SPEC.md):
 *   - Descriptive only: "this text has X", never "you are X".
 *   - No AI-detection claim — Tile 4 / sample C read "one signature of
 *     flattened prose", never "this is AI".
 *   - The absolutist list has clinical provenance but is read here purely as
 *     a linguistic pattern, never a mental-state inference.
 */

import wordlists from './wordlists.json';
import nrcData from './nrc_emolex_v1.json';

type WordList = { construct: string; source: string; clinical_caveat?: string; terms: string[] };

const LISTS = wordlists.lists as Record<'hedges' | 'certainty_boosters' | 'absolutist' | 'stance_shift' | 'transitions', WordList>;
export const WORDLISTS_VERSION = wordlists.version;

const NRC_WORDS = nrcData.words as Record<string, string[]>;
const NRC_SPECIFIC = new Set<string>(nrcData.specific_emotions);
export const NRC_VERSION = nrcData.version;
export const NRC_SOURCE = nrcData.source;
export const NRC_LICENSE_NOTE = nrcData.license_note;
export const NRC_WORD_COUNT = nrcData.word_count;

// ── Tokenizing helpers ───────────────────────────────────────────────────────

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function wordCount(text: string): number {
  const matches = text.trim().match(/[A-Za-z']+/g);
  return matches ? matches.length : 0;
}

const SENT_SPLIT = /(?<=[.!?])\s+/;

function splitSentences(text: string): string[] {
  return text
    .trim()
    .split(SENT_SPLIT)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Case-insensitive, word-bounded count of every term in a list against text. */
function countTerms(text: string, terms: string[]): { count: number; hits: Record<string, number> } {
  let count = 0;
  const hits: Record<string, number> = {};
  for (const term of terms) {
    const pattern = new RegExp(`\\b${escapeRegex(term)}\\b`, 'gi');
    const found = text.match(pattern);
    if (found && found.length) {
      count += found.length;
      hits[term] = found.length;
    }
  }
  return { count, hits };
}

function density(count: number, totalWords: number): number {
  return totalWords > 0 ? count / totalWords : 0;
}

function tokenize(text: string): string[] {
  const matches = text.match(/[A-Za-z']+/g);
  return matches ? matches.map((w) => w.toLowerCase()) : [];
}

// ── Tile results ─────────────────────────────────────────────────────────────

export interface BarSide {
  density: number;      // matches per word, 0..1
  count: number;
  hits: Record<string, number>;
}

export interface Tile1Result {
  openness: BarSide;
  certainty: BarSide; // certainty_boosters ∪ absolutist, combined density
  boostersHits: Record<string, number>;
  absolutistHits: Record<string, number>;
}

export interface Tile2Result {
  count: number;
  density: number;
  hits: Record<string, number>;
}

export interface Tile3Result {
  sentenceCount: number;
  meanLength: number | null;
  stdev: number | null;
  coefficientOfVariation: number | null; // stdev / mean
  tooShort: boolean; // fewer than 3 sentences — honest "can't map a trajectory" case
}

export interface Tile4Result {
  count: number;
  density: number;
  hits: Record<string, number>;
}

export interface Tile5Result {
  hasData: boolean; // false if no NRC-tagged word occurs at all
  diversity: number; // distinct emotion-tagged words / total words
  distinctCount: number;
  specificity: number | null; // specific-emotion occurrences / all emotion-tagged occurrences; null if hasData is false
  specificOccurrences: number;
  genericOnlyOccurrences: number;
  categoryTally: Record<string, number>; // occurrences per specific emotion (anger, joy, ...)
  matchedWords: Record<string, string[]>; // matched word -> its NRC categories
}

export interface ReadinessInfo {
  words: number;
  sentences: number;
  epistemicDensity: number; // hedges + stance_shift, combined, informational only
  epistemicDensityLabel: 'not enough text yet' | 'light' | 'moderate' | 'dense';
  syntacticVariationLabel: 'not enough text yet' | 'low' | 'moderate' | 'high';
}

export interface TextLensResult {
  words: number;
  tile1: Tile1Result;
  tile2: Tile2Result;
  tile3: Tile3Result;
  tile4: Tile4Result;
  tile5: Tile5Result;
}

// ── Tile 5 — emotion vocabulary diversity & specificity (NRC EmoLex) ─────────

function analyseEmotionVocab(text: string, totalWords: number): Tile5Result {
  const tokens = tokenize(text);
  const distinct = new Set<string>();
  const matchedWords: Record<string, string[]> = {};
  const categoryTally: Record<string, number> = {};
  let specificOccurrences = 0;
  let genericOnlyOccurrences = 0;

  for (const tok of tokens) {
    const cats = NRC_WORDS[tok];
    if (!cats) continue;
    distinct.add(tok);
    matchedWords[tok] = cats;
    const specificCats = cats.filter((c) => NRC_SPECIFIC.has(c));
    if (specificCats.length > 0) {
      specificOccurrences++;
      for (const c of specificCats) categoryTally[c] = (categoryTally[c] ?? 0) + 1;
    } else {
      genericOnlyOccurrences++;
    }
  }

  const totalTagged = specificOccurrences + genericOnlyOccurrences;
  return {
    hasData: totalTagged > 0,
    diversity: density(distinct.size, totalWords),
    distinctCount: distinct.size,
    specificity: totalTagged > 0 ? specificOccurrences / totalTagged : null,
    specificOccurrences,
    genericOnlyOccurrences,
    categoryTally,
    matchedWords,
  };
}

// ── Main analysis ────────────────────────────────────────────────────────────

export function analyse(text: string): TextLensResult {
  const words = wordCount(text);
  const sentences = splitSentences(text);

  const hedges = countTerms(text, LISTS.hedges.terms);
  const boosters = countTerms(text, LISTS.certainty_boosters.terms);
  const absolutist = countTerms(text, LISTS.absolutist.terms);
  const stance = countTerms(text, LISTS.stance_shift.terms);
  const transitions = countTerms(text, LISTS.transitions.terms);

  const certaintyCount = boosters.count + absolutist.count;

  const tile1: Tile1Result = {
    openness: { density: density(hedges.count, words), count: hedges.count, hits: hedges.hits },
    certainty: { density: density(certaintyCount, words), count: certaintyCount, hits: { ...boosters.hits, ...absolutist.hits } },
    boostersHits: boosters.hits,
    absolutistHits: absolutist.hits,
  };

  const tile2: Tile2Result = {
    count: stance.count,
    density: density(stance.count, words),
    hits: stance.hits,
  };

  let tile3: Tile3Result;
  if (sentences.length < 3) {
    tile3 = { sentenceCount: sentences.length, meanLength: null, stdev: null, coefficientOfVariation: null, tooShort: true };
  } else {
    const lengths = sentences.map((s) => wordCount(s));
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const variance = lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length;
    const stdev = Math.sqrt(variance);
    tile3 = {
      sentenceCount: sentences.length,
      meanLength: mean,
      stdev,
      coefficientOfVariation: mean > 0 ? stdev / mean : 0,
      tooShort: false,
    };
  }

  const tile4: Tile4Result = {
    count: transitions.count,
    density: density(transitions.count, words),
    hits: transitions.hits,
  };

  const tile5 = analyseEmotionVocab(text, words);

  return { words, tile1, tile2, tile3, tile4, tile5 };
}

/** Live, non-blocking readiness info for the strip under the input box. */
export function readiness(text: string): ReadinessInfo {
  const words = wordCount(text);
  const sentences = splitSentences(text).length;
  const hedges = countTerms(text, LISTS.hedges.terms).count;
  const stance = countTerms(text, LISTS.stance_shift.terms).count;
  const epistemicDensity = density(hedges + stance, words);
  const epistemicDensityLabel: ReadinessInfo['epistemicDensityLabel'] =
    words < 15 ? 'not enough text yet' : epistemicDensity < 0.015 ? 'light' : epistemicDensity < 0.04 ? 'moderate' : 'dense';

  let syntacticVariationLabel: ReadinessInfo['syntacticVariationLabel'];
  if (sentences < 3) {
    syntacticVariationLabel = 'not enough text yet';
  } else {
    const lengths = splitSentences(text).map((s) => wordCount(s));
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const variance = lengths.reduce((a, b) => a + (b - mean) ** 2, 0) / lengths.length;
    const cv = mean > 0 ? Math.sqrt(variance) / mean : 0;
    syntacticVariationLabel = cv < 0.25 ? 'low' : cv < 0.5 ? 'moderate' : 'high';
  }

  return { words, sentences, epistemicDensity, epistemicDensityLabel, syntacticVariationLabel };
}

export function getListMeta(name: keyof typeof LISTS) {
  return LISTS[name];
}

export function getNrcMeta() {
  return { version: NRC_VERSION, source: NRC_SOURCE, licenseNote: NRC_LICENSE_NOTE, wordCount: NRC_WORD_COUNT };
}
