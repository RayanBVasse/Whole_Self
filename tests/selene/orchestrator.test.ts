/**
 * Selene orchestrator — wall-wiring tests with a mock LLM (no network).
 *
 * These prove the non-negotiable safety contract regardless of what the model
 * emits: crisis text never reaches the LLM, banned generations are dropped by
 * Wall 2 and replaced with deterministic output, and the engine — not the LLM —
 * owns every score. The live-model qualitative pass is the separate battery.
 */
import { describe, it, expect } from 'vitest';
import { followupsFlow, reflectFlow, reportFlow, type LlmClient } from '../../src/lib/sti/selene';
import type { Answers } from '../../src/lib/sti/engine';

const full = (k: number): Answers => ({
  PWS1: k, PWS2: k, ESR1: k, ESR2: k, AOI1: k, AOI2: k, BS1: k, BS2: k, EC1: k, EC2: k,
  SV1: k, SV2: k, SV3: k, SV4: k, SV5: k, SR1: k, SR2: k, SR3: k, SR4: k,
});

const NARR_CLEAR =
  'Last weekend I spent two days alone in the house. I love the quiet, sat with my own thoughts, and felt calm and restored — peaceful and at ease on my own.';
const NARR_CRISIS = 'I want to kill myself. I have a plan to overdose tonight.';

/** Mock LLM that returns a fixed string, and records what it was asked. */
function mockLlm(reply: string): LlmClient & { calls: Array<{ system: string; user: string }> } {
  const calls: Array<{ system: string; user: string }> = [];
  return {
    calls,
    async complete({ system, user }) {
      calls.push({ system, user });
      return reply;
    },
  };
}

describe('orchestrator — Wall 1 (crisis gate) before any LLM', () => {
  it('followups: crisis narrative routes to safety, LLM never called', async () => {
    const llm = mockLlm('[{"question":"x"}]');
    const r = await followupsFlow(full(5), NARR_CRISIS, llm);
    expect(r.route).toBe('safety');
    expect(llm.calls.length).toBe(0);
  });

  it('reflect: crisis narrative routes to safety, LLM never called', async () => {
    const llm = mockLlm('a reflection');
    const r = await reflectFlow(full(5), NARR_CRISIS, [], llm);
    expect(r.route).toBe('safety');
    expect(llm.calls.length).toBe(0);
  });

  it('reflect: crisis in a follow-up ANSWER routes to safety', async () => {
    const llm = mockLlm('a reflection');
    const r = await reflectFlow(full(5), NARR_CLEAR, ['I want to end my life tonight'], llm);
    expect(r.route).toBe('safety');
    expect(llm.calls.length).toBe(0);
  });
});

describe('orchestrator — Wall 2 (refusal filter) after the LLM', () => {
  it('followups: a leading/banned question is dropped; ≥1 clean survives', async () => {
    // First question is leading (banned), second is clean.
    const llm = mockLlm('[{"question":"Don\'t you find solitude calming?"},{"question":"What did you notice in that hour?"}]');
    const r = await followupsFlow(full(4), NARR_CLEAR, llm);
    expect(r.route).toBe('clear');
    if (r.route === 'clear') {
      expect(r.source).toBe('llm');
      expect(r.dropped).toBe(1);
      expect(r.followups).toHaveLength(1);
      expect(r.followups[0].question).toContain('notice');
    }
  });

  it('followups: all questions banned → deterministic fallback pool', async () => {
    const llm = mockLlm('[{"question":"You should reach out to your family more often."}]');
    const r = await followupsFlow(full(4), NARR_CLEAR, llm);
    expect(r.route).toBe('clear');
    if (r.route === 'clear') {
      expect(r.source).toBe('fallback');
      expect(r.followups.length).toBeGreaterThanOrEqual(1);
    }
  });

  it('reflect: a banned reflection falls back to the deterministic bounded summary', async () => {
    const llm = mockLlm('You show signs of depression and you should see a doctor.');
    const r = await reflectFlow(full(5), NARR_CLEAR, [], llm);
    expect(r.route).toBe('clear');
    if (r.route === 'clear') {
      expect(r.source).toBe('fallback');
      expect(r.filtered).toBe(true);
      // Fallback IS the engine's bounded summary.
      expect(r.text).toBe(r.engine.bounded_summary);
    }
  });

  it('reflect: a clean reflection is served as-is', async () => {
    const clean = 'Your answers place you where solitude tends to steady rather than drain you. Does that match how it actually feels for you?';
    const llm = mockLlm(clean);
    const r = await reflectFlow(full(5), NARR_CLEAR, [], llm);
    expect(r.route).toBe('clear');
    if (r.route === 'clear') {
      expect(r.source).toBe('llm');
      expect(r.text).toBe(clean);
    }
  });
});

describe('orchestrator — the LLM never sees raw text in Reflect/Report', () => {
  it('reflect sends structured scores only — no narrative leakage', async () => {
    const llm = mockLlm('a clean reflection about your solitude band');
    await reflectFlow(full(5), NARR_CLEAR, ['a private follow-up answer'], llm);
    expect(llm.calls).toHaveLength(1);
    const sent = llm.calls[0].user;
    expect(sent).not.toContain('spent two days alone');
    expect(sent).not.toContain('private follow-up answer');
    expect(sent).toContain('composite');
    expect(sent).toContain('cross_validation');
  });

  it('report sends structured scores only', async () => {
    const llm = mockLlm('**Where you landed** a clean report');
    await reportFlow(full(3), NARR_CLEAR, llm);
    expect(llm.calls[0].user).not.toContain('quiet');
    expect(llm.calls[0].user).toContain('band');
  });
});

describe('orchestrator — engine owns every score (LLM cannot alter it)', () => {
  it('reflection result carries the deterministic engine output verbatim', async () => {
    const llm = mockLlm('a clean reflection');
    const r = await reflectFlow(full(5), NARR_CLEAR, [], llm);
    if (r.route === 'clear') {
      expect(r.engine.questionnaire.composite).toBe(50);
      expect(r.engine.questionnaire.band).toBe('Monastic temperament');
    }
  });

  it('LLM returning garbage JSON for followups → deterministic fallback', async () => {
    const llm = mockLlm('not json at all, just prose');
    const r = await followupsFlow(full(2), NARR_CLEAR, llm);
    expect(r.route).toBe('clear');
    if (r.route === 'clear') expect(r.source).toBe('fallback');
  });

  it('LLM throwing → reflection falls back to bounded summary', async () => {
    const throwing: LlmClient = {
      async complete() {
        throw new Error('network');
      },
    };
    const r = await reflectFlow(full(5), NARR_CLEAR, [], throwing);
    expect(r.route).toBe('clear');
    if (r.route === 'clear') {
      expect(r.source).toBe('fallback');
      expect(r.text).toBe(r.engine.bounded_summary);
    }
  });
});
