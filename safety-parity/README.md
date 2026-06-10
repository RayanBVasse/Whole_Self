# Safety parity (the hard gate)

Proves the TypeScript safety walls match the Python reference of record before
any LLM endpoint can ship. Two layers:

1. **Batteries** (`tests/safety/*.battery.test.ts`) — the 21 crisis-gate cases
   and 17 refusal-filter cases ported verbatim from the Python modules.
2. **Differential parity** (`tests/safety/differential.test.ts`) — runs a large
   deterministic corpus through both the TS ports and the vendored Python
   oracle and asserts identical decisions.

## Run it locally

```bash
npm run oracle:verify          # vendored Python oracle matches its checksums
npm run parity:build-corpus    # -> safety-parity/corpus.json
python safety-parity/oracle.py # -> safety-parity/oracle.json   (Windows: py -3 …)
npm test                       # batteries + differential parity
```

`corpus.json` and `oracle.json` are generated artifacts (gitignored) — always
rebuilt against the current oracle so the test never runs against stale data.
CI (`.github/workflows/safety.yml`) runs the exact same sequence on every push
and PR to `main`.

## Files

| File | Role |
|---|---|
| `corpus.mjs` | deterministic corpus generator (shared contract via `corpus.json`) |
| `build-corpus.mjs` | writes `corpus.json` |
| `oracle.py` | runs the vendored Python modules over the corpus → `oracle.json` |
| `verify-oracle-checksums.mjs` | guards `safety/python_oracle/` against drift |

## Reference of record

The canonical safety modules live in the project plan folder; verbatim copies
are vendored at [`../safety/python_oracle/`](../safety/python_oracle/) for CI.
The TS ports they guard: `src/lib/safety/crisisGate.ts`,
`src/lib/safety/refusalFilter.ts`.
