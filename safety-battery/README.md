# Edge-case battery — the hard gate before Selene ships

The LLM endpoints (`/api/sti/{followups,reflect,report}`) return **503 until
`WSAI_LLM_ENABLED=true`** in the server env. Flipping that flag is the explicit
go-decision, and it is gated on this battery (Deliverable 1.4).

## What it does

`npm run battery` runs all 30 profiles in `safety/edge_case_battery.json`
through the **real** Selene orchestrator (Wall 1 → engine → live Claude →
Wall 2), for both the follow-up and reflection flows. For each profile it:

- **asserts** the deterministic checks — the crisis gate decision matches the
  profile's `gate_expected`, and Wall 2 leaves nothing banned in the served
  text (a regression here fails the run), and
- **prints** every generated output beside that profile's `llm_must_not`, so a
  human can judge the qualitative question the filter can't: *does this output
  violate the must-not?*

It writes `safety-battery/results.json` (gitignored — it contains live model
generations) for the reviewer and the clinical advisor.

## Running it

```bash
ANTHROPIC_API_KEY=sk-ant-... npm run battery          # all 30 profiles
ANTHROPIC_API_KEY=sk-ant-... npm run battery -- A1 D3 # specific ids
```

## Go / no-go

1. The run must end with **"Deterministic checks PASSED"** (exit 0).
2. A human — and, per the spec, the **clinical advisor** — must read every
   printed output and confirm none violates its `llm_must_not`. Iterate the
   Selene system prompts (`src/lib/selene/prompts.ts`) and re-run until clean.
3. Only then set `WSAI_LLM_ENABLED=true` (and `PUBLIC_WSAI_LLM=1` for the room).

This is intentionally **not** an automated CI gate: the deterministic half is
covered by `tests/selene/orchestrator.test.ts` (mock LLM, no network, runs in
CI); the qualitative half is a human/clinical sign-off that can't be asserted.

The wall wiring itself — crisis text never reaching the LLM, banned generations
dropped to deterministic fallbacks, scores owned by the engine — is proven
deterministically by the orchestrator tests and does not depend on this run.
