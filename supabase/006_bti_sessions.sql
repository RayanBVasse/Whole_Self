-- Migration 006 — wsai.bti_sessions
-- Beyond Tribe (BTI) module: multi-phase bonding pattern + mechanism + capacity + optional domains.
-- Run as superuser or service_role in the wsai schema.

CREATE TABLE IF NOT EXISTS wsai.bti_sessions (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Lifecycle
  status           text NOT NULL DEFAULT 'intake_in_progress'
                     CHECK (status IN ('intake_in_progress', 'reflected')),
  created_at       timestamptz NOT NULL DEFAULT now(),
  last_active_at   timestamptz NOT NULL DEFAULT now(),

  -- Mode: quick (Phase 1 only, 32 items) or complete (Phases 1-3, 54 items)
  mode             text CHECK (mode IN ('quick', 'complete')),

  -- Multi-phase resume ref (stored while intake_in_progress)
  resume_ref       jsonb,

  -- Scored outputs (populated on completion)
  phase1_scores    jsonb,          -- { fusion, transactional, organic, autonomous } normalised 0-1
  phase2_top       jsonb,          -- top bonding mechanism facets [ { facet, score } ]
  phase3_summary   jsonb,          -- raw phase3 answers (descriptive; not a composite score)
  phase4_ratings   jsonb,          -- [ { domain, nourishing, constraining } ] or null

  -- Bounded summary text (deterministic, no LLM)
  bounded_summary  text,

  -- Engine version for forward-compatibility
  engine_version   text
);

-- RLS: users own their own rows
ALTER TABLE wsai.bti_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY bti_sessions_owner ON wsai.bti_sessions
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Fast lookup: latest session per user
CREATE INDEX IF NOT EXISTS bti_sessions_user_active
  ON wsai.bti_sessions (user_id, last_active_at DESC);

-- Permissions (explicit grant needed — GRANT ON ALL TABLES in 001 only covers tables existing at that time)
GRANT SELECT, INSERT, UPDATE, DELETE ON wsai.bti_sessions TO authenticated;
GRANT ALL ON wsai.bti_sessions TO service_role;
