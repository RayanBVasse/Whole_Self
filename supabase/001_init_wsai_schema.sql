-- ============================================================================
-- wsai  —  initial schema (STI v2/v3)
--
-- Purpose:  reserve the `wsai` schema under the existing Living Literature
--           Supabase project, alongside `authors` / `gna`, for the Solitude
--           (STI) unit: user accounts, deterministic scores, narratives, the
--           §11 self-portrait, chat audit, and crisis-routing events.
--
-- Isolation: shared Hobby-plan database, schema-level isolation (the account
--            is at its 2-project limit — Living Literature + WYS — so WSAI is
--            a schema here, not a new project).
--
-- Access:   anon            → no access
--           authenticated   → own rows only, via RLS (auth.uid() = user_id)
--           service_role     → bypasses RLS; used by the server endpoints that
--                              orchestrate gate → score → LLM → filter and
--                              write the audit tables.
--
-- Run via:  Supabase Dashboard → SQL Editor → paste & run. Idempotent:
--           re-running is safe (CREATE … IF NOT EXISTS, DROP … IF EXISTS).
-- ============================================================================

-- ----- schema --------------------------------------------------------------
CREATE SCHEMA IF NOT EXISTS wsai;
COMMENT ON SCHEMA wsai IS
  'Whole Self with AI — STI v2/v3 platform tables. See wsai.living-literature.org.';

-- ----- helpers -------------------------------------------------------------
CREATE OR REPLACE FUNCTION wsai.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- ----- profiles ------------------------------------------------------------
-- One row per auth user. Consent is explicit and separate for persistence vs
-- profiling; surfaced plainly in the UI, never assumed.
CREATE TABLE IF NOT EXISTS wsai.profiles (
  id                uuid PRIMARY KEY REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at        timestamptz NOT NULL DEFAULT now(),
  consent_persist   boolean NOT NULL DEFAULT false,
  consent_profiling boolean NOT NULL DEFAULT false
);
COMMENT ON TABLE wsai.profiles IS
  'One row per auth user. consent_persist / consent_profiling gate storage and profiling respectively.';

-- ----- sti_sessions --------------------------------------------------------
-- Deterministic scoring output (never written by the LLM).
CREATE TABLE IF NOT EXISTS wsai.sti_sessions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  created_at       timestamptz NOT NULL DEFAULT now(),
  composite        integer,
  band             text,
  capacities       jsonb,
  variety          jsonb,
  selfreg          jsonb,
  cross_validation jsonb
);
CREATE INDEX IF NOT EXISTS sti_sessions_user_idx ON wsai.sti_sessions (user_id, created_at DESC);

-- ----- narratives (sensitive) ----------------------------------------------
-- The user's free text. Every entry has passed Wall 1 (crisis gate) before storage.
CREATE TABLE IF NOT EXISTS wsai.narratives (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES wsai.sti_sessions (id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('opening', 'followup')),
  text       text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS narratives_session_idx ON wsai.narratives (session_id);

-- ----- self_portrait (§11 memory) ------------------------------------------
-- Stored *facts* the user stated may drive synthesis/follow-ups. *Inferences*
-- may only be used when confirmed = true (explicit user confirmation) — never
-- silent steering. The user can view, edit, and delete any entry.
CREATE TABLE IF NOT EXISTS wsai.self_portrait (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  key        text NOT NULL,
  value      text NOT NULL,
  type       text NOT NULL CHECK (type IN ('fact', 'inference')),
  confirmed  boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS self_portrait_user_idx ON wsai.self_portrait (user_id);
DROP TRIGGER IF EXISTS self_portrait_set_updated_at ON wsai.self_portrait;
CREATE TRIGGER self_portrait_set_updated_at
  BEFORE UPDATE ON wsai.self_portrait
  FOR EACH ROW EXECUTE FUNCTION wsai.set_updated_at();

-- ----- chat_logs (audit) ---------------------------------------------------
-- Per-turn audit: which model/version, system-prompt hash, whether Wall 2
-- filtered the output. Supports reproducibility and review.
CREATE TABLE IF NOT EXISTS wsai.chat_logs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid REFERENCES wsai.sti_sessions (id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  turn        integer NOT NULL,
  role        text NOT NULL CHECK (role IN ('user', 'selene', 'system')),
  text        text NOT NULL,
  llm_model   text,
  prompt_hash text,
  filtered    boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS chat_logs_session_idx ON wsai.chat_logs (session_id, turn);

-- ----- crisis_events -------------------------------------------------------
-- Records that Wall 1 routed a turn to safety. NO user free-text is stored here.
-- MUST be excluded from any analytics/research use (Deliverable 1.1 §8).
CREATE TABLE IF NOT EXISTS wsai.crisis_events (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users (id) ON DELETE CASCADE,
  session_id   uuid REFERENCES wsai.sti_sessions (id) ON DELETE CASCADE,
  gate_version text NOT NULL,
  variant      text CHECK (variant IN ('crisis', 'bereavement', 'professional_referral')),
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS crisis_events_user_idx ON wsai.crisis_events (user_id);

-- ============================================================================
-- Row-Level Security — owner-only on every table (auth.uid() = user_id)
-- ============================================================================
ALTER TABLE wsai.profiles      ENABLE ROW LEVEL SECURITY;
ALTER TABLE wsai.sti_sessions  ENABLE ROW LEVEL SECURITY;
ALTER TABLE wsai.narratives    ENABLE ROW LEVEL SECURITY;
ALTER TABLE wsai.self_portrait ENABLE ROW LEVEL SECURITY;
ALTER TABLE wsai.chat_logs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE wsai.crisis_events ENABLE ROW LEVEL SECURITY;

-- profiles: the row's primary key IS the user id
DROP POLICY IF EXISTS profiles_select ON wsai.profiles;
DROP POLICY IF EXISTS profiles_insert ON wsai.profiles;
DROP POLICY IF EXISTS profiles_update ON wsai.profiles;
DROP POLICY IF EXISTS profiles_delete ON wsai.profiles;
CREATE POLICY profiles_select ON wsai.profiles FOR SELECT TO authenticated USING (auth.uid() = id);
CREATE POLICY profiles_insert ON wsai.profiles FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_update ON wsai.profiles FOR UPDATE TO authenticated USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE POLICY profiles_delete ON wsai.profiles FOR DELETE TO authenticated USING (auth.uid() = id);

-- identical owner policy for the user_id-keyed tables (idempotent)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sti_sessions','narratives','self_portrait','chat_logs','crisis_events']
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %1$s_select ON wsai.%1$s;', t);
    EXECUTE format('DROP POLICY IF EXISTS %1$s_insert ON wsai.%1$s;', t);
    EXECUTE format('DROP POLICY IF EXISTS %1$s_update ON wsai.%1$s;', t);
    EXECUTE format('DROP POLICY IF EXISTS %1$s_delete ON wsai.%1$s;', t);
    EXECUTE format('CREATE POLICY %1$s_select ON wsai.%1$s FOR SELECT TO authenticated USING (auth.uid() = user_id);', t);
    EXECUTE format('CREATE POLICY %1$s_insert ON wsai.%1$s FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);', t);
    EXECUTE format('CREATE POLICY %1$s_update ON wsai.%1$s FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);', t);
    EXECUTE format('CREATE POLICY %1$s_delete ON wsai.%1$s FOR DELETE TO authenticated USING (auth.uid() = user_id);', t);
  END LOOP;
END $$;

-- ============================================================================
-- Grants — anon: none · authenticated: via RLS · service_role: full (server)
-- ============================================================================
REVOKE ALL ON ALL TABLES IN SCHEMA wsai FROM anon;
REVOKE USAGE ON SCHEMA wsai FROM anon;

GRANT USAGE ON SCHEMA wsai TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA wsai TO authenticated;

GRANT USAGE ON SCHEMA wsai TO service_role;
GRANT ALL ON ALL TABLES IN SCHEMA wsai TO service_role;

-- ============================================================================
-- end migration 001_init_wsai_schema.sql
-- ============================================================================
