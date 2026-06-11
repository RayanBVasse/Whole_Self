/**
 * STI engine differential parity — the hard gate for "scoring matches
 * sti_engine.py". Asserts the TS port produces results identical to the Python
 * engine over a deterministic corpus (every field; numbers within float-repr
 * tolerance, everything else exact).
 *
 * Inputs are pre-generated so node and python evaluate identical pairs:
 *   1. node engine-parity/build-corpus.mjs   -> corpus.json
 *   2. python engine-parity/oracle.py        -> oracle.json
 *   3. vitest run                            -> this test
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { run, type Answers } from '../../src/lib/sti/engine';

const here = dirname(fileURLToPath(import.meta.url));
const parityDir = join(here, '..', '..', 'engine-parity');
const corpusPath = join(parityDir, 'corpus.json');
const oraclePath = join(parityDir, 'oracle.json');

const TOL = 1e-9;

/** Recursive compare; numbers within TOL, everything else strict. Returns mismatch paths. */
function compare(ts: unknown, py: unknown, path: string, out: string[]): void {
  if (typeof ts === 'number' && typeof py === 'number') {
    if (Math.abs(ts - py) > TOL) out.push(`${path}: ts=${ts} py=${py}`);
    return;
  }
  if (Array.isArray(ts) || Array.isArray(py)) {
    if (!Array.isArray(ts) || !Array.isArray(py) || ts.length !== py.length) {
      out.push(`${path}: array shape ts=${JSON.stringify(ts)} py=${JSON.stringify(py)}`);
      return;
    }
    ts.forEach((v, i) => compare(v, py[i], `${path}[${i}]`, out));
    return;
  }
  if (ts && py && typeof ts === 'object' && typeof py === 'object') {
    const ks = new Set([...Object.keys(ts as object), ...Object.keys(py as object)]);
    for (const k of ks) compare((ts as any)[k], (py as any)[k], `${path}.${k}`, out);
    return;
  }
  if (ts !== py) out.push(`${path}: ts=${JSON.stringify(ts)} py=${JSON.stringify(py)}`);
}

interface CorpusEntry { answers: Answers; narrative: string }
let corpus: CorpusEntry[] = [];
let oracle: { count: number; results: unknown[] };

beforeAll(() => {
  const missing: string[] = [];
  if (!existsSync(corpusPath)) missing.push('corpus.json (node engine-parity/build-corpus.mjs)');
  if (!existsSync(oraclePath)) missing.push('oracle.json (python engine-parity/oracle.py)');
  if (missing.length) throw new Error('Engine parity inputs missing — generate them first:\n  ' + missing.join('\n  '));
  corpus = JSON.parse(readFileSync(corpusPath, 'utf8'));
  oracle = JSON.parse(readFileSync(oraclePath, 'utf8'));
});

describe('STI engine: TS port vs Python oracle', () => {
  it('corpus and oracle are aligned and non-trivial', () => {
    expect(corpus.length).toBeGreaterThan(60);
    expect(oracle.results.length).toBe(corpus.length);
  });

  it('every result matches the oracle exactly', () => {
    const mismatches: string[] = [];
    for (let i = 0; i < corpus.length; i++) {
      const ts = run(corpus[i].answers, corpus[i].narrative);
      compare(ts, oracle.results[i], `#${i}`, mismatches);
    }
    expect(mismatches.slice(0, 20)).toEqual([]);
    expect(mismatches.length).toBe(0);
  });
});
