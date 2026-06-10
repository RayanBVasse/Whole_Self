/**
 * Verifies the vendored Python oracle modules match their recorded checksums,
 * so the differential parity test is always run against the intended reference
 * of record (and drift is caught loudly). Run in CI before the parity test.
 *
 *   node safety-parity/verify-oracle-checksums.mjs
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const oracleDir = join(here, '..', 'safety', 'python_oracle');
const checksumFile = join(oracleDir, 'CHECKSUMS.sha256');

const expected = new Map();
for (const line of readFileSync(checksumFile, 'utf8').split('\n')) {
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
  console.error(
    '\nVendored Python oracle does not match CHECKSUMS.sha256.\n' +
      'If the canonical safety modules changed, re-vendor them, update the\n' +
      'checksums, and re-run the differential parity test.',
  );
  process.exit(1);
}
console.log('oracle checksums verified.');
