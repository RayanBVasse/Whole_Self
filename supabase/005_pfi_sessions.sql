-- ============================================================================
-- wsai  —  migration 005: PFI (Persona) session table
--
-- Purpose:  create the pfi_sessions table with two-phase resume support.
--           Phase 1: 18 dispositional items; Phase 2: contexts grid (3-6 settings,
--           4 ratings each → 7 indices). Same RLS pattern as pri/cci sessions.
--
-- Resume ref captures full state:
--   { phase, phase1_idx, phase1_answers, contexts, context_idx, item_key_idx }
--
-- State machine:
--   intake_in_progress -> reflected
--   (one row per RUN; a retake starts a new row)
--
-- Run via: Supabase Dashboard → SQL Editor → paste & run. Idempotent.
-- ============================================================================

CREATE TABLE IF NOT EXISTS wsai.pfi_sessions (
  id             uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid        NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at     timestamptz NOT NULL DEFAULT now(),
  last_active_at timestamptz NOT NULL DEFAULT now(),

  -- State machine
  status         text        NOT NULL DEFAULT 'intake_in_progress',

  -- Resume pointer (full two-phase state)
  resume_ref     jsonb,

  -- Phase 1 per-facet scores (0–1 normalised, 5 facets)
  phase1_facets  jsonb,
  -- { self_monitoring, audience_awareness, cross_context_consistency,
  --   presentation_effort, felt_alignment }

  -- Phase 2 computed indices
  pfi_indices    jsonb,
  -- { persona_variability, mean_felt_self, mean_editing, mean_effort,
  --   felt_self_range, most_me_context, least_me_context, context_count }

  -- Named contexts with per-context ratings (array of objects)
  contexts       jsonb,
  -- [{ label, feels_like_me, editing, effort, seen }, ...]
  -- Stored verbatim so the user can see and delete their own labels.

  -- Bounded summary shown back to user
  bounded_summary  text,
  engine_version   text,

  CONSTRAINT pfi_sessions_status_check
    CHECK (status IN ('intake_in_progress', 'reflected'))
);

-- RLS: owner-only (mirrors pri/cci sessions)
ALTER TABLE wsai.pfi_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "pfi owner" ON wsai.pfi_sessions;
CREATE POLICY "pfi owner" ON wsai.pfi_sessions
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

-- Index for dashboard + resume lookups
CREATE INDEX IF NOT EXISTS pfi_sessions_user_active_idx
  ON wsai.pfi_sessions (user_id, last_active_at DESC);

COMMENT ON TABLE wsai.pfi_sessions IS
  'One row per PFI (Persona) run — accumulates as the longitudinal record for each user.';
COMMENT ON COLUMN wsai.pfi_sessions.resume_ref IS
  'Two-phase resume pointer: { phase, phase1_idx, phase1_answers, contexts, context_idx, item_key_idx }.';
COMMENT ON COLUMN wsai.pfi_sessions.phase1_facets IS
  'Dispositional facet normalised means (0–1): self_monitoring, audience_awareness, cross_context_consistency, presentation_effort, felt_alignment.';
COMMENT ON COLUMN wsai.pfi_sessions.pfi_indices IS
  'Context-grid indices: persona_variability (SD), mean_felt_self, mean_editing, mean_effort, felt_self_range, most_me_context, least_me_context, context_count.';
COMMENT ON COLUMN wsai.pfi_sessions.contexts IS
  'User-supplied context labels and per-context ratings. Stored verbatim — deletable by the user.';

-- Permissions (explicit grant needed — GRANT ON ALL TABLES in 001 only covers tables existing at that time)
GRANT SELECT, INSERT, UPDATE, DELETE ON wsai.pfi_sessions TO authenticated;
GRANT ALL ON wsai.pfi_sessions TO service_role;
