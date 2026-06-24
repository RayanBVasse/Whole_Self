-- ============================================================================
-- wsai  —  migration 003: PRI (Inner Life) session table
--
-- Purpose:  create the pri_sessions table with block-level resume support,
--           four sub-scores, narrative arc/diverge results, and the same
--           RLS pattern (auth.uid() = user_id) as sti_sessions.
--
-- Blocks:
--   A  Richness    (PRLQ, 12 items, placeholder)
--   B  Curiosity   (5DCR, 25 items, placeholder)
--   C  Reflection  (SRIS, 12 items, placeholder)
--   D  Narrative   (NISE, 22 items, placeholder)
--   + 3 McAdams free-text prompts (stored separately as narratives)
--
-- State machine:
--   intake_in_progress -> intake_complete -> reflected
--   (one row per RUN; a retake starts a new row)
--
-- Run via: Supabase Dashboard → SQL Editor → paste & run. Idempotent.
-- ============================================================================

CREATE TABLE IF NOT EXISTS wsai.pri_sessions (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),

  -- State machine
  status         text        NOT NULL DEFAULT 'intake_in_progress',

  -- Resume pointer (block + item index + partial answers + McAdams texts so far)
  resume_ref     jsonb,

  -- Four sub-scores (0–1 normalised)
  richness              numeric(5,4),
  curiosity             numeric(5,4),
  reflection            numeric(5,4),
  narrative_identity    numeric(5,4),
  composite             numeric(5,4),

  -- Band strings
  richness_band         text,
  curiosity_band        text,
  reflection_band       text,
  narrative_band        text,

  -- Sub-dimension breakdowns (JSONB maps)
  curiosity_subdims     jsonb,    -- { joyous_exploration, deprivation_sensitivity, … }
  reflection_subdims    jsonb,    -- { self_reflection, insight }

  -- Narrative-flow layer results
  arc_result            jsonb,    -- { redemption, contamination, trajectory }
  diverge_reflection    jsonb,    -- DivergeResponse for Block C
  diverge_narrative     jsonb,    -- DivergeResponse for McAdams texts

  -- Bounded summary shown back to user
  bounded_summary       text,
  engine_version        text,

  CONSTRAINT pri_sessions_status_check
    CHECK (status IN ('intake_in_progress', 'intake_complete', 'reflected'))
);

-- RLS: owner-only (mirrors sti_sessions)
ALTER TABLE wsai.pri_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pri owner" ON wsai.pri_sessions;
CREATE POLICY "pri owner" ON wsai.pri_sessions
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Index for dashboard + resume lookups
CREATE INDEX IF NOT EXISTS pri_sessions_user_active_idx
  ON wsai.pri_sessions (user_id, last_active_at DESC);

-- Narrative table reused for McAdams free-text (role = 'mcadams_high' / 'mcadams_low' / 'mcadams_turning')
-- No schema changes needed — narratives table from 001 already has role text + session_id.

COMMENT ON TABLE wsai.pri_sessions IS
  'One row per PRI (Inner Life) run — accumulates as the longitudinal record for each user.';
COMMENT ON COLUMN wsai.pri_sessions.resume_ref IS
  'Block-level resume pointer: { idx, answers, block, mcadams } — so a user can pause between blocks.';
COMMENT ON COLUMN wsai.pri_sessions.arc_result IS
  'McAdams redemption/contamination arc from narrative-flow /arc — { redemption, contamination, trajectory }.';
COMMENT ON COLUMN wsai.pri_sessions.diverge_reflection IS
  'Cross-validation flags for Block C narrative vs SRIS self-report score, from narrative-flow /diverge.';
COMMENT ON COLUMN wsai.pri_sessions.diverge_narrative IS
  'Cross-validation flags for McAdams narrative vs NISE score, from narrative-flow /diverge.';

-- Permissions (explicit grant needed — GRANT ON ALL TABLES in 001 only covers tables existing at that time)
GRANT SELECT, INSERT, UPDATE, DELETE ON wsai.pri_sessions TO authenticated;
GRANT ALL ON wsai.pri_sessions TO service_role;
