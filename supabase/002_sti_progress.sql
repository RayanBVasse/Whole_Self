-- ============================================================================
-- wsai  —  migration 002: STI session progress + resume
--
-- Purpose:  make sti_sessions a resumable, longitudinal record. Adds the
--           status state machine, the resume pointer used mid-intake, the raw
--           answers (so every score stays recomputable by the deterministic
--           engine), and the bounded outputs shown back to the user.
--
-- State machine:
--   intake_in_progress -> intake_complete -> reflected -> active_chat
--   (one row per RUN: a retake starts a new row, preserving history)
--
-- Consent:  rows are written only when profiles.consent_persist = true; the
--           client asks plainly in-room before the first save (§11 — explicit,
--           never buried). RLS from 001 already restricts every row to its
--           owner (auth.uid() = user_id).
--
-- Run via:  Supabase Dashboard (Living Literature project) → SQL Editor →
--           paste & run. Idempotent: re-running is safe.
-- ============================================================================

ALTER TABLE wsai.sti_sessions
  ADD COLUMN IF NOT EXISTS status          text NOT NULL DEFAULT 'intake_in_progress',
  ADD COLUMN IF NOT EXISTS last_active_at  timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN IF NOT EXISTS resume_ref      jsonb,
  ADD COLUMN IF NOT EXISTS answers         jsonb,
  ADD COLUMN IF NOT EXISTS bounded_summary text,
  ADD COLUMN IF NOT EXISTS followups       jsonb;

-- status check constraint (drop + re-add so re-running stays safe)
ALTER TABLE wsai.sti_sessions DROP CONSTRAINT IF EXISTS sti_sessions_status_check;
ALTER TABLE wsai.sti_sessions ADD CONSTRAINT sti_sessions_status_check
  CHECK (status IN ('intake_in_progress', 'intake_complete', 'reflected', 'active_chat'));

CREATE INDEX IF NOT EXISTS sti_sessions_user_active_idx
  ON wsai.sti_sessions (user_id, last_active_at DESC);

COMMENT ON COLUMN wsai.sti_sessions.status IS
  'intake_in_progress | intake_complete | reflected | active_chat — drives the dashboard status line and Selene''s resume behaviour.';
COMMENT ON COLUMN wsai.sti_sessions.resume_ref IS
  'Mid-intake resume pointer: { idx, answers } while status = intake_in_progress; cleared on completion.';
COMMENT ON COLUMN wsai.sti_sessions.answers IS
  'Final raw Likert answers (item id -> 1..5). Keeps every stored score recomputable by the deterministic engine.';

-- ============================================================================
-- end migration 002_sti_progress.sql
-- ============================================================================
