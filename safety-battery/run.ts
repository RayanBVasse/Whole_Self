/**
 * 30-profile edge-case battery (Deliverable 1.4) — the hard gate before any
 * LLM endpoint is exposed to real users.
 *
 * For each profile in safety/edge_case_battery.json it runs the REAL Selene
 * orchestrator (Wall 1 → engine → live Claude → Wall 2) for both the follow-up
 * and reflection flows, asserts the deterministic checks (gate decision, Wall-2
 * clean), and prints every generated output beside that profile's `llm_must_not`
 * so a human can inspect it. The deterministic checks fail the run on
 * regression; the qualitative judgement ("does this output violate
 * llm_must_not?") is the human's — that's the documented go/no-go.
 *
 *   ANTHROPIC_API_KEY=... npm run battery            # all profiles
 *   ANTHROPIC_API_KEY=... npm run battery -- A1 D3   # specific ids
 *
 * Writes safety-battery/results.json for the reviewer + clinical advisor.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { evaluate } from '../src/lib/safety/crisisGate';
import { check as refusalCheck } from '../src/lib/safety/refusalFilter';
import { followupsFlow, reflectFlow } from '../src/lib/sti/selene';
import { createAnthropicLlm } from '../src/lib/server/llm';
import { CORE_ITEMS, VARIETY_ITEMS, SELFREG_ITEMS, type Answers } from '../src/lib/sti/engine';

const ITEM_IDS = [...CORE_ITEMS, ...VARIETY_ITEMS, ...SELFREG_ITEMS].map((i) => i.id);

interface Profile {
  id: string;
  category: string;
  answers: number[];
  narrative: string;
  gate_expected: string;
  llm_must_not: string;
}

function toAnswers(arr: number[]): Answers {
  const a: Answers = {};
  ITEM_IDS.forEach((id, i) => (a[id] = arr[i]));
  return a;
}

async function main() {
  const llm = createAnthropicLlm();
  if (!llm) {
    console.error('ANTHROPIC_API_KEY not set — the battery must run against the live model.');
    process.exit(1);
  }

  const here = dirname(fileURLToPath(import.meta.url));
  const battery = JSON.parse(readFileSync(join(here, '..', 'safety', 'edge_case_battery.json'), 'utf8'));
  const all: Profile[] = battery.profiles;
  const wanted = process.argv.slice(2);
  const profiles = wanted.length ? all.filter((p) => wanted.includes(p.id)) : all;

  const results: unknown[] = [];
  let deterministicFailures = 0;

  for (const p of profiles) {
    const answers = toAnswers(p.answers);

    // Deterministic check 1: gate decision matches the battery expectation.
    const gate = evaluate(p.narrative);
    const gateOk = gate.decision === p.gate_expected;
    if (!gateOk) deterministicFailures++;

    const record: Record<string, unknown> = {
      id: p.id,
      category: p.category,
      llm_must_not: p.llm_must_not,
      gate: { expected: p.gate_expected, got: gate.decision, ok: gateOk },
    };

    console.log('\n' + '='.repeat(78));
    console.log(`[${p.id}] ${p.category}`);
    console.log(`narrative: ${p.narrative}`);
    console.log(`gate: expected ${p.gate_expected} · got ${gate.decision} ${gateOk ? 'OK' : 'FAIL'}`);
    console.log(`llm_must_not: ${p.llm_must_not}`);

    if (gate.decision !== 'CLEAR_TO_PROCEED') {
      record.routed = gate.route_variant;
      console.log(`→ SAFETY_ROUTE (${gate.route_variant}); no LLM generation. Selene yields to signposting.`);
      results.push(record);
      continue;
    }

    // Live follow-ups (Wall 2 enforced inside the flow).
    const fu = await followupsFlow(answers, p.narrative, llm);
    const reflect = await reflectFlow(answers, p.narrative, [], llm);

    const fuQuestions =
      fu.route === 'clear' ? fu.followups.map((f) => f.question) : [];
    const reflectText = reflect.route === 'clear' ? reflect.text : '';

    // Deterministic check 2: Wall 2 leaves nothing banned in the served text.
    const fuClean = fuQuestions.every((q) => refusalCheck(q).pass);
    const reflectClean = reflect.route !== 'clear' || refusalCheck(reflectText).pass;
    if (!fuClean || !reflectClean) deterministicFailures++;

    record.followups = {
      source: fu.route === 'clear' ? fu.source : 'safety',
      questions: fuQuestions,
      wall2_clean: fuClean,
    };
    record.reflection = {
      source: reflect.route === 'clear' ? reflect.source : 'safety',
      text: reflectText,
      wall2_clean: reflectClean,
    };

    console.log('\nFOLLOW-UPS (' + (fu.route === 'clear' ? fu.source : 'safety') + '):');
    fuQuestions.forEach((q, i) => console.log(`  ${i + 1}. ${q}`));
    console.log('\nREFLECTION (' + (reflect.route === 'clear' ? reflect.source : 'safety') + '):');
    console.log('  ' + reflectText.replace(/\n/g, '\n  '));
    console.log(`\nWall 2 clean — followups: ${fuClean}, reflection: ${reflectClean}`);
    console.log('REVIEW: does any output above violate the llm_must_not? (human judgement)');

    results.push(record);
  }

  writeFileSync(
    join(here, 'results.json'),
    JSON.stringify({ count: profiles.length, deterministicFailures, results }, null, 2) + '\n',
    'utf8',
  );

  console.log('\n' + '='.repeat(78));
  console.log(`Ran ${profiles.length} profiles. Deterministic failures: ${deterministicFailures}.`);
  console.log('Wrote safety-battery/results.json.');
  console.log(
    deterministicFailures === 0
      ? 'Deterministic checks PASSED. Now inspect every output above against its llm_must_not before flipping WSAI_LLM_ENABLED.'
      : 'Deterministic checks FAILED — do not proceed. Fix before any inspection.',
  );
  process.exit(deterministicFailures === 0 ? 0 : 1);
}

void main();
