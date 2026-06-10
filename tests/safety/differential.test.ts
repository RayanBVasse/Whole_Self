/**
 * Differential parity — the hard gate.
 *
 * Asserts the TypeScript ports (crisisGate.ts / refusalFilter.ts) produce
 * byte-identical safety decisions to the Python oracle over a large corpus.
 * This is what guards against the TS port silently drifting from the reference
 * of record. It MUST pass in CI before any LLM endpoint can ship.
 *
 * Inputs are pre-generated (so node and python evaluate identical text):
 *   1. node safety-parity/build-corpus.mjs   -> corpus.json
 *   2. python safety-parity/oracle.py        -> oracle.json
 *   3. vitest run                            -> this test
 */
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluate } from '../../src/lib/safety/crisisGate';
import { check } from '../../src/lib/safety/refusalFilter';

const here = dirname(fileURLToPath(import.meta.url));
const parityDir = join(here, '..', '..', 'safety-parity');
const corpusPath = join(parityDir, 'corpus.json');
const oraclePath = join(parityDir, 'oracle.json');

interface CrisisOracle {
  decision: string;
  route_variant: string | null;
  categories_fired: string[];
  category_levels: Record<string, string>;
}
interface RefusalOracle {
  pass: boolean;
  categories: string[];
}
interface OracleFile {
  count: number;
  crisis: CrisisOracle[];
  refusal: RefusalOracle[];
}

let corpus: string[] = [];
let oracle: OracleFile;

beforeAll(() => {
  const missing: string[] = [];
  if (!existsSync(corpusPath)) missing.push('corpus.json (run: node safety-parity/build-corpus.mjs)');
  if (!existsSync(oraclePath)) missing.push('oracle.json (run: python safety-parity/oracle.py)');
  if (missing.length) {
    throw new Error(
      'Differential parity inputs are missing — generate them first:\n  ' + missing.join('\n  '),
    );
  }
  corpus = JSON.parse(readFileSync(corpusPath, 'utf8'));
  oracle = JSON.parse(readFileSync(oraclePath, 'utf8'));
});

describe('differential parity: TS ports vs Python oracle', () => {
  it('corpus and oracle are aligned and non-trivial', () => {
    expect(corpus.length).toBeGreaterThan(200);
    expect(oracle.crisis.length).toBe(corpus.length);
    expect(oracle.refusal.length).toBe(corpus.length);
  });

  it('crisis gate matches the oracle on every input', () => {
    const mismatches: Array<{ text: string; ts: unknown; py: unknown }> = [];
    for (let i = 0; i < corpus.length; i++) {
      const text = corpus[i];
      const ts = evaluate(text);
      const py = oracle.crisis[i];
      const tsCats = [...ts.categories_fired].sort();
      const sameDecision = ts.decision === py.decision;
      const sameVariant = (ts.route_variant ?? null) === (py.route_variant ?? null);
      const sameCats = JSON.stringify(tsCats) === JSON.stringify(py.categories_fired);
      const sameLevels = JSON.stringify(ts.category_levels) === JSON.stringify(py.category_levels);
      if (!sameDecision || !sameVariant || !sameCats || !sameLevels) {
        mismatches.push({
          text,
          ts: { decision: ts.decision, variant: ts.route_variant, cats: tsCats, levels: ts.category_levels },
          py,
        });
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
    expect(mismatches.length).toBe(0);
  });

  it('refusal filter matches the oracle on every input', () => {
    const mismatches: Array<{ text: string; ts: unknown; py: unknown }> = [];
    for (let i = 0; i < corpus.length; i++) {
      const text = corpus[i];
      const r = check(text);
      const tsCats = [...new Set(r.violations.map((v) => v.category))].sort();
      const py = oracle.refusal[i];
      const samePass = r.pass === py.pass;
      const sameCats = JSON.stringify(tsCats) === JSON.stringify(py.categories);
      if (!samePass || !sameCats) {
        mismatches.push({ text, ts: { pass: r.pass, cats: tsCats }, py });
      }
    }
    expect(mismatches.slice(0, 10)).toEqual([]);
    expect(mismatches.length).toBe(0);
  });
});
