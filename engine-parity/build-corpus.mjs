/**
 * Writes the deterministic STI engine corpus to engine-parity/corpus.json.
 * Both the Python oracle and the Vitest differential test read this exact file.
 *
 *   node engine-parity/build-corpus.mjs
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { buildCorpus } from './corpus.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const corpus = buildCorpus();
writeFileSync(join(here, 'corpus.json'), JSON.stringify(corpus) + '\n', 'utf8');
console.log(`wrote ${corpus.length} STI corpus entries`);
