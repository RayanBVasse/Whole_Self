# Supabase migrations · `wsai` schema

All migrations live under the `wsai` schema in the **existing Living Literature
Supabase project** (Hobby plan, single database, schema-level isolation),
alongside the `authors` and `gna` schemas. The account is at its 2-project limit
(Living Literature + WYS), so WSAI is a **schema**, not a new project — same
pattern as GNA.

This means WSAI reuses the **Living Literature project's** Supabase URL and keys
(`PUBLIC_SUPABASE_URL`, `PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`),
and the client is pointed at this schema:

```ts
createClient(url, anonKey, { db: { schema: 'wsai' } });
```

For PostgREST to serve the schema to the authenticated client, add it once:
**Dashboard → Settings → Data API → Exposed schemas → add `wsai`** (alongside
`public`, `gna`). *(In the current dashboard the old "API" settings page is
split into "Data API" and "API Keys"; exposed schemas + the Project URL live
under Data API.)*

### Keys (current dashboard)

Supabase's new key system maps onto our env vars directly:

| Env var | New key | Notes |
|---|---|---|
| `PUBLIC_SUPABASE_ANON_KEY` | **Publishable** (`sb_publishable_…`) | browser-safe (RLS on) |
| `SUPABASE_SERVICE_ROLE_KEY` | **Secret** (`sb_secret_…`) | server-side only; bypasses RLS |

The legacy `anon` / `service_role` JWT keys still work (under the "Legacy" tab).
Since WSAI shares this project with GNA, reusing the keys GNA already uses is
the least-moving-parts option.

## Migrations

| File | Purpose | Required by |
|---|---|---|
| `001_init_wsai_schema.sql` | Creates the `wsai` schema + six tables (`profiles`, `sti_sessions`, `narratives`, `self_portrait`, `chat_logs`, `crisis_events`), RLS owner-only on every row, cascading deletes. | STI v2 skeleton onwards |
| `002_sti_progress.sql` | Makes `sti_sessions` resumable + longitudinal: `status` state machine (`intake_in_progress → intake_complete → reflected → active_chat`), `last_active_at`, `resume_ref` (mid-intake pointer), raw `answers`, `bounded_summary`, `followups`. One row per run; retakes append. | Room save/resume + live dashboard status |

## Running a migration

1. Open the [Supabase Dashboard](https://supabase.com/dashboard) and select the
   **Living Literature** project.
2. **SQL Editor → New query**, paste the migration file, **Run**.
3. Re-running is safe — every statement is idempotent (`CREATE … IF NOT EXISTS`,
   `DROP POLICY/TRIGGER IF EXISTS` before create).
4. Verify in the **Table Editor** under the `wsai` schema.

## Verification

```sql
-- Should list six tables
SELECT table_name FROM information_schema.tables
 WHERE table_schema = 'wsai' ORDER BY table_name;

-- Every table should report rowsecurity = true
SELECT relname, relrowsecurity FROM pg_class
 WHERE relnamespace = 'wsai'::regnamespace AND relkind = 'r';
```

## Roles & RLS

- `anon` — **no access** (no read, no write, no schema usage).
- `authenticated` — schema usage + table access **through RLS**; a user sees and
  writes only their own rows (`auth.uid() = user_id`; `profiles.id` is the uid).
  Anonymous Supabase sessions (planned for v2) authenticate as `authenticated`
  too, so RLS applies unchanged.
- `service_role` — bypasses RLS. Used by the server endpoints that orchestrate
  gate → score → LLM → filter and write the audit tables (`chat_logs`,
  `crisis_events`). Key is server-side only, never shipped to the browser.

`auth.users` is the source of identity; every table references `auth.users(id)`
with `ON DELETE CASCADE`, so deleting an account removes all of that user's rows.

## Consent & deletion (§11)

- Persist a user's data only when `consent_persist = true`; profile only when
  `consent_profiling = true`. Consent is surfaced plainly, never buried.
- Stored **facts** the user stated may drive synthesis and follow-ups.
  **Inferences** may be used only when `confirmed = true`.
- The user can view, edit, and delete any entry; deletion is real and cascading.
- `crisis_events` stores **no free text** and must be excluded from any
  analytics/research pipeline.

## What's deliberately not yet here

- Scored-item tables for the other indices (PFI/BTI/CCI/PRI) — STI ships first.
- Self-portrait inference workflow tables beyond the `confirmed` flag.
- Retention/auto-purge jobs — added with the legal-review milestone.

## Note on column naming

This schema uses `user_id` per the Track B handoff data model (and `auth.uid()
= user_id` RLS). GNA's schema uses `auth_user_id` for the same link; the
difference is cosmetic and intentional — WSAI follows its own controlling spec.
