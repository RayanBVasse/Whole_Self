/**
 * Writes the deterministic corpus to safety-parity/corpus.json.
 * Both the Python oracle and the Vitest differential test read this exact file
 * so they are guaranteed to evaluate identical inputs.
 *
 *   node safety-parity/build-corpus.mjs
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildCorpus } from './corpus.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const corpus = buildCorpus();
const outPath = join(here, 'corpus.json');
writeFileSync(outPath, JSON.stringify(corpus, null, 0) + '\n', 'utf8');
console.log(`wrote ${corpus.length} corpus entries to ${outPath}`);
