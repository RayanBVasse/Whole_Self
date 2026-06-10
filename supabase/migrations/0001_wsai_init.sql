-- =============================================================================
-- WSAI — initial schema (STI v2/v3)
-- Dedicated Postgres schema `wsai`. Every table is keyed by user_id and guarded
-- by Row-Level Security: a user can only ever read/write their own rows
-- (auth.uid() = user_id). Deletion is real and cascading (Selene spec §11).
--
-- After applying, expose the schema to the API:
--   Supabase dashboard → Settings → API → Exposed schemas → add "wsai"
-- and point the client at it: createClient(url, key, { db: { schema: 'wsai' } }).
-- =============================================================================

create schema if not exists wsai;
grant usage on schema wsai to anon, authenticated;

-- Reusable updated_at trigger -------------------------------------------------
create or replace function wsai.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- profiles --------------------------------------------------------------------
-- One row per auth user. Consent is explicit and separate for persistence vs
-- profiling; surfaced plainly in the UI, never assumed.
create table wsai.profiles (
  id                uuid primary key references auth.users (id) on delete cascade,
  created_at        timestamptz not null default now(),
  consent_persist   boolean not null default false,
  consent_profiling boolean not null default false
);

-- sti_sessions ----------------------------------------------------------------
-- Deterministic scoring output (never written by the LLM).
create table wsai.sti_sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  created_at       timestamptz not null default now(),
  composite        integer,
  band             text,
  capacities       jsonb,
  variety          jsonb,
  selfreg          jsonb,
  cross_validation jsonb
);
create index sti_sessions_user_idx on wsai.sti_sessions (user_id, created_at desc);

-- narratives (sensitive) ------------------------------------------------------
-- The user's free text. Every entry has passed Wall 1 before storage.
create table wsai.narratives (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references wsai.sti_sessions (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  role       text not null check (role in ('opening', 'followup')),
  text       text not null,
  created_at timestamptz not null default now()
);
create index narratives_session_idx on wsai.narratives (session_id);

-- self_portrait (§11 memory) --------------------------------------------------
-- Stored *facts* the user stated may drive synthesis/follow-ups. *Inferences*
-- may only be used when confirmed = true (explicit user confirmation) — never
-- silent steering. The user can view, edit, and delete any entry.
create table wsai.self_portrait (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  key        text not null,
  value      text not null,
  type       text not null check (type in ('fact', 'inference')),
  confirmed  boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index self_portrait_user_idx on wsai.self_portrait (user_id);
create trigger self_portrait_set_updated_at
  before update on wsai.self_portrait
  for each row execute function wsai.set_updated_at();

-- chat_logs (audit) -----------------------------------------------------------
-- Per-turn audit trail: which model/version, system-prompt hash, whether Wall 2
-- filtered the output. Supports reproducibility and review.
create table wsai.chat_logs (
  id          uuid primary key default gen_random_uuid(),
  session_id  uuid references wsai.sti_sessions (id) on delete cascade,
  user_id     uuid not null references auth.users (id) on delete cascade,
  turn        integer not null,
  role        text not null check (role in ('user', 'selene', 'system')),
  text        text not null,
  llm_model   text,
  prompt_hash text,
  filtered    boolean not null default false,
  created_at  timestamptz not null default now()
);
create index chat_logs_session_idx on wsai.chat_logs (session_id, turn);

-- crisis_events ---------------------------------------------------------------
-- Records that Wall 1 routed a turn to safety. NO user free-text is stored here.
-- MUST be excluded from any analytics/research use (1.1 §8).
create table wsai.crisis_events (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  session_id   uuid references wsai.sti_sessions (id) on delete cascade,
  gate_version text not null,
  variant      text check (variant in ('crisis', 'bereavement', 'professional_referral')),
  created_at   timestamptz not null default now()
);
create index crisis_events_user_idx on wsai.crisis_events (user_id);

-- =============================================================================
-- Row-Level Security — owner-only on every table (auth.uid() = user_id)
-- =============================================================================
alter table wsai.profiles      enable row level security;
alter table wsai.sti_sessions  enable row level security;
alter table wsai.narratives    enable row level security;
alter table wsai.self_portrait enable row level security;
alter table wsai.chat_logs     enable row level security;
alter table wsai.crisis_events enable row level security;

-- profiles: the row's primary key IS the user id
create policy profiles_select on wsai.profiles for select using (auth.uid() = id);
create policy profiles_insert on wsai.profiles for insert with check (auth.uid() = id);
create policy profiles_update on wsai.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
create policy profiles_delete on wsai.profiles for delete using (auth.uid() = id);

-- helper: identical owner policy for the user_id-keyed tables
do $$
declare t text;
begin
  foreach t in array array['sti_sessions','narratives','self_portrait','chat_logs','crisis_events']
  loop
    execute format('create policy %1$s_select on wsai.%1$s for select using (auth.uid() = user_id);', t);
    execute format('create policy %1$s_insert on wsai.%1$s for insert with check (auth.uid() = user_id);', t);
    execute format('create policy %1$s_update on wsai.%1$s for update using (auth.uid() = user_id) with check (auth.uid() = user_id);', t);
    execute format('create policy %1$s_delete on wsai.%1$s for delete using (auth.uid() = user_id);', t);
  end loop;
end $$;

-- Table privileges (RLS still restricts rows). anon gets nothing.
grant select, insert, update, delete on all tables in schema wsai to authenticated;
grant usage, select on all sequences in schema wsai to authenticated;
