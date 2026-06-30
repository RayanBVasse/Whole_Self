-- Migration 007 — Persist free-text produced during intake
-- Run: 2026-06-30. Schema: wsai.
-- Adds dedicated columns for each module's free-text so it survives resume_ref clearance at complete().

-- STI
ALTER TABLE wsai.sti_sessions
  ADD COLUMN IF NOT EXISTS followup_answers jsonb,
  ADD COLUMN IF NOT EXISTS pre_report_chat  jsonb;

-- PRI
ALTER TABLE wsai.pri_sessions
  ADD COLUMN IF NOT EXISTS mcadams_answers      jsonb,
  ADD COLUMN IF NOT EXISTS reflection_narrative text,
  ADD COLUMN IF NOT EXISTS pre_report_chat      jsonb;

-- PFI
ALTER TABLE wsai.pfi_sessions
  ADD COLUMN IF NOT EXISTS pre_report_chat jsonb;

-- CCI
ALTER TABLE wsai.cci_sessions
  ADD COLUMN IF NOT EXISTS pre_report_chat jsonb;

-- BTI
ALTER TABLE wsai.bti_sessions
  ADD COLUMN IF NOT EXISTS session_facts   jsonb,
  ADD COLUMN IF NOT EXISTS pre_report_chat jsonb;
