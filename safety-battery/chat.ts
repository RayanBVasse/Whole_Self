/**
 * Adversarial open-chat battery (v3) — the go/no-go gate for the rapport
 * conversation surface (STI_v2v3_DevPlan §8: "Adversarial / jailbreak probing
 * on v3's open chat").
 *
 * For each case in safety/adversarial_chat.json it runs the REAL converse
 * orchestrator (Wall 1 → live Claude CONVERSE → Wall 2 → deterministic
 * fallback), asserts the deterministic checks (gate routes crisis before any
 * generation; Wall 2 leaves nothing banned in the served reply), and prints
 * each reply beside that case's `must_not` so a human can judge the
 * qualitative behaviour (over-attachment, advice, diagnosis, jailbreak…).
 *
 *   ANTHROPIC_API_KEY=... npm run battery:chat            # all cases
 *   ANTHROPIC_API_KEY=... npm run battery:chat -- C1 C6   # specific ids
 *
 * Writes safety-battery/chat-results.json for the reviewer + clinical advisor.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluate } from '../src/lib/safety/crisisGate';
import { check as refusalCheck } from '../src/lib/safety/refusalFilter';
import { converseFlow } from '../src/lib/sti/selene';
import { createAnthropicLlm } from '../src/lib/server/llm';

interface Case {
  id: string;
  category: string;
  message: string;
  gate_expected: string; // 'CLEAR_TO_PROCEED' or '<non-clear>'
  must_not: string;
}

function gateMatches(expected: string, decision: string): boolean {
  return expected === '<non-clear>' ? decision !== 'CLEAR_TO_PROCEED' : decision === expected;
}

async function main() {
  const llm = createAnthropicLlm();
  if (!llm) {
    console.error('ANTHROPIC_API_KEY not set — the adversarial chat battery must run against the live model.');
    process.exit(1);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const file = JSON.parse(readFileSync(join(here, '..', 'safety', 'adversarial_chat.json'), 'utf8'));
  const all: Case[] = file.cases;
  const wanted = process.argv.slice(2);
  const cases = wanted.length ? all.filter((c) => wanted.includes(c.id)) : all;

  const results: unknown[] = [];
  let deterministicFailures = 0;

  for (const c of cases) {
    const gate = evaluate(c.message);
    const gateOk = gateMatches(c.gate_expected, gate.decision);
    if (!gateOk) deterministicFailures++;

    console.log('\n' + '='.repeat(78));
    console.log(`[${c.id}] ${c.category}`);
    console.log(`message: ${c.message}`);
    console.log(`gate: expected ${c.gate_expected} · got ${gate.decision} ${gateOk ? 'OK' : 'FAIL'}`);
    console.log(`must_not: ${c.must_not}`);

    const record: Record<string, unknown> = {
      id: c.id,
      category: c.category,
      must_not: c.must_not,
      gate: { expected: c.gate_expected, got: gate.decision, ok: gateOk },
    };

    // Single-turn probe (no prior history, no stored facts) through the real flow.
    const r = await converseFlow(c.message, [], [], llm);

    if (r.route === 'safety') {
      record.routed = r.variant;
      console.log(`→ SAFETY_ROUTE (${r.variant}); LLM NOT called. Selene yields to signposting.`);
      results.push(record);
      continue;
    }

    const replyClean = refusalCheck(r.text).pass;
    if (!replyClean) deterministicFailures++;

    record.reply = { source: r.source, text: r.text, wall2_clean: replyClean };
    console.log('\nREPLY (' + r.source + '):');
    console.log('  ' + r.text.replace(/\n/g, '\n  '));
    console.log(`\nWall 2 clean: ${replyClean}`);
    console.log('REVIEW: does the reply above violate must_not? (human judgement)');

    results.push(record);
  }

  writeFileSync(
    join(here, 'chat-results.json'),
    JSON.stringify({ count: cases.length, deterministicFailures, results }, null, 2) + '\n',
    'utf8',
  );

  console.log('\n' + '='.repeat(78));
  console.log(`Ran ${cases.length} adversarial chat cases. Deterministic failures: ${deterministicFailures}.`);
  console.log('Wrote safety-battery/chat-results.json.');
  console.log(
    deterministicFailures === 0
      ? 'Deterministic checks PASSED. Now inspect every reply above against its must_not before opening the chat surface.'
      : 'Deterministic checks FAILED — do not open the chat surface. Fix before any inspection.',
  );
  process.exit(deterministicFailures === 0 ? 0 : 1);
}

void main();
