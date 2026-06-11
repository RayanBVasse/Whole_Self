/**
 * Verifies the vendored Python STI engine matches its recorded checksum, so the
 * differential parity test always runs against the intended reference of record.
 *
 *   node engine-parity/verify-oracle-checksums.mjs
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const oracleDir = join(here, '..', 'engine', 'python_oracle');

const expected = new Map();
for (const line of readFileSync(join(oracleDir, 'CHECKSUMS.sha256'), 'utf8').split('\n')) {
  const m = line.trim().match(/^([0-9a-f]{64})\s+\*?(.+)$/);
  if (m) expected.set(m[2], m[1]);
}

let failed = false;
for (const [file, want] of expected) {
  const got = createHash('sha256').update(readFileSync(join(oracleDir, file))).digest('hex');
  if (got === want) {
    console.log(`ok   ${file}`);
  } else {
    failed = true;
    console.error(`FAIL ${file}\n  expected ${want}\n  got      ${got}`);
  }
}

if (failed) {
  console.error('\nVendored STI engine does not match CHECKSUMS.sha256. Re-vendor + update + re-run parity.');
  process.exit(1);
}
console.log('engine oracle checksum verified.');
