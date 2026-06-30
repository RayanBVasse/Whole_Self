-- Migration 008 — Whole Self report storage
-- Run this in Supabase SQL editor before using the "Write my full report" button.
-- Schema: wsai.

CREATE TABLE IF NOT EXISTS wsai.whole_self_reports (
  id              uuid DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at      timestamptz DEFAULT now() NOT NULL,
  engine_version  text NOT NULL,
  findings_packet jsonb NOT NULL,
  report_html     text NOT NULL
);

-- One report per user (generate-once model; reset via deletion).
CREATE UNIQUE INDEX IF NOT EXISTS whole_self_reports_user_id_idx
  ON wsai.whole_self_reports (user_id);

ALTER TABLE wsai.whole_self_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_only" ON wsai.whole_self_reports
  USING  (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
