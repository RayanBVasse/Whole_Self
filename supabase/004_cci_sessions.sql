-- ============================================================================
-- wsai  —  migration 004: CCI (Cross-Cultural Orientation) session table
--
-- Purpose:  create the cci_sessions table with gate-aware resume support,
--           two section scores (section 2 null if gate=no), and the same
--           RLS pattern (auth.uid() = user_id) as pri_sessions.
--
-- Gate: CCI-GATE (yes/no). Gate=yes → both sections (42 items). Gate=no → Section 1 only (24 items).
-- Section 1: cultural_self_orientation — facets: independent, interdependent, vertical_orientation, harmony_face
-- Section 2: multicultural_navigation  — facets: heritage_maintenance, host_engagement,
--            bicultural_integration, frame_switching, belonging
--
-- State machine:
--   intake_in_progress -> reflected
--   (one row per RUN; a retake starts a new row)
--
-- Run via: Supabase Dashboard → SQL Editor → paste & run. Idempotent.
-- ============================================================================

CREATE TABLE IF NOT EXISTS wsai.cci_sessions (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),

  -- State machine
  status         text        NOT NULL DEFAULT 'intake_in_progress',

  -- Gate answer stored with session (conditions interpretation)
  gate_answer    text,

  -- Resume pointer: { idx, answers, gate_answer, section_id }
  resume_ref     jsonb,

  -- Section 1 per-facet scores (0–1 normalised; always present on completion)
  section1_facets  jsonb,   -- { independent, interdependent, vertical_orientation, harmony_face }

  -- Section 2 per-facet scores (null if gate=no)
  section2_facets  jsonb,   -- { heritage_maintenance, host_engagement, bicultural_integration, frame_switching, belonging }

  -- Bounded summary shown back to user
  bounded_summary  text,
  engine_version   text,

  CONSTRAINT cci_sessions_status_check
    CHECK (status IN ('intake_in_progress', 'reflected')),
  CONSTRAINT cci_sessions_gate_check
    CHECK (gate_answer IS NULL OR gate_answer IN ('yes', 'no'))
);

-- RLS: owner-only (mirrors pri_sessions)
ALTER TABLE wsai.cci_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "cci owner" ON wsai.cci_sessions;
CREATE POLICY "cci owner" ON wsai.cci_sessions
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Index for dashboard + resume lookups
CREATE INDEX IF NOT EXISTS cci_sessions_user_active_idx
  ON wsai.cci_sessions (user_id, last_active_at DESC);

COMMENT ON TABLE wsai.cci_sessions IS
  'One row per CCI (Cross-Cultural Orientation) run — accumulates as the longitudinal record for each user.';
COMMENT ON COLUMN wsai.cci_sessions.gate_answer IS
  'CCI-GATE branch: "yes" = both sections (42 items); "no" = Section 1 only (24 items). Stored to condition interpretation.';
COMMENT ON COLUMN wsai.cci_sessions.resume_ref IS
  'Resume pointer: { idx, answers, gate_answer, section_id } — so a user can pause mid-section.';
COMMENT ON COLUMN wsai.cci_sessions.section1_facets IS
  'Cultural Self-Orientation per-facet normalised means (0–1): { independent, interdependent, vertical_orientation, harmony_face }.';
COMMENT ON COLUMN wsai.cci_sessions.section2_facets IS
  'Multicultural Navigation per-facet normalised means (0–1): { heritage_maintenance, host_engagement, bicultural_integration, frame_switching, belonging }. NULL if gate=no.';

-- Permissions (explicit grant needed — GRANT ON ALL TABLES in 001 only covers tables existing at that time)
GRANT SELECT, INSERT, UPDATE, DELETE ON wsai.cci_sessions TO authenticated;
GRANT ALL ON wsai.cci_sessions TO service_role;
