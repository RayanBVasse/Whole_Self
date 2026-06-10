# WSAI Supabase schema

Dedicated `wsai` Postgres schema for the STI v2/v3 app. Every table is keyed by
`user_id` and guarded by Row-Level Security (`auth.uid() = user_id`), so a user
can only ever read or write their own rows. Deletion is real and cascading.

## Tables

| Table | Purpose | Sensitivity |
|---|---|---|
| `profiles` | one row per auth user; `consent_persist` / `consent_profiling` | — |
| `sti_sessions` | deterministic scoring output (never written by the LLM) | — |
| `narratives` | user free text (opening + follow-ups) — each has passed Wall 1 | **sensitive** |
| `self_portrait` | §11 memory: facts vs inferences; inferences need `confirmed` | sensitive |
| `chat_logs` | per-turn audit: model, prompt hash, Wall-2 `filtered` flag | audit |
| `crisis_events` | that Wall 1 routed a turn to safety — **no free text stored** | **exclude from analytics/research** |

## Applying

The migration is plain SQL — apply it via the Supabase SQL editor, or the CLI:

```bash
supabase db push          # with the WSAI project linked
# or paste supabase/migrations/0001_wsai_init.sql into the SQL editor
```

Then **expose the schema to the API**:
**Dashboard → Settings → API → Exposed schemas → add `wsai`**, and point the
client at it:

```ts
createClient(url, anonKey, { db: { schema: 'wsai' } });
```

## Consent & deletion (§11)

- Persist a user's data only when `consent_persist = true`; profile only when
  `consent_profiling = true`. Consent is surfaced plainly, never buried.
- Stored **facts** the user stated may drive synthesis and follow-ups.
  **Inferences** may be used only when `confirmed = true`.
- The user can view, edit, and delete any entry. `on delete cascade` from
  `auth.users` means account deletion removes every row across all tables.
- `crisis_events` stores no free text and must be excluded from any
  analytics/research pipeline.

## Auth model (to confirm at the Milestone-5 checkpoint)

Default plan: **anonymous Supabase sessions for v2** (minimise data footprint),
requiring a real account only to persist across sessions / build the
self-portrait (v3). Anonymous sessions still receive a `uid`, so RLS applies
unchanged.
