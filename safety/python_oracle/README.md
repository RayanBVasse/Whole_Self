# Python safety oracle (vendored, read-only)

These two modules are **verbatim copies** of the deterministic safety reference
of record. They are vendored here only so CI can differential-test the
TypeScript ports against them. **Do not edit them** — change the canonical
source first, then re-vendor.

| File | Deliverable | Canonical source |
|---|---|---|
| `crisis_gate.py` | 1.1 — Wall 1 (crisis gate) | `…/Psychometric Synthesis Platform/safety/crisis_gate.py` |
| `refusal_filter.py` | 1.3 — Wall 2 (refusal post-filter) | `…/Psychometric Synthesis Platform/safety/refusal_filter.py` |

## Provenance / integrity

SHA-256 at time of vendoring (2026-06-10):

```
c41e128a75f0b2e514361a21aaffa2e24f2edb9d49e8bdfba76425e23ac8901e  crisis_gate.py
0786b94da4d24c305915dfa203ced21da308fa4a08195dee1f47ba6c8eecba80  refusal_filter.py
```

`safety/python_oracle/CHECKSUMS.sha256` holds these and is verified in CI
(`npm run oracle:verify`). If the canonical modules change, re-copy them here,
update the checksums, and re-run the parity test — the TS ports must match the
new oracle before any LLM endpoint ships.

## The TS ports these guard

- `src/lib/safety/crisisGate.ts`  ↔ `crisis_gate.py`
- `src/lib/safety/refusalFilter.ts` ↔ `refusal_filter.py`
