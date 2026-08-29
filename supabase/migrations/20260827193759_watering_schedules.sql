-- ============================================================================
-- Migration: watering_schedules
-- Purpose:
--   * Add a per-plant 'Watering Schedule' system (adaptive + AI-assisted).
--   * watering_schedules : one active schedule per plant (UNIQUE plant_id).
--     Combines a base recommendation by species, growing conditions, watering
--     history, an AI recommendation and an optional user-defined interval.
--   * watering_logs      : append-only history of every actual watering event.
--   * source            discriminates where the current interval comes from:
--       'ai'        -> AI recommendation is currently applied
--       'user'      -> user manually overrode the interval
--       'default'   -> fallback to the base recommendation by species
--       'adaptive'  -> derived from the user's actual watering history
--   * RLS is scoped to the row owner via auth.uid() = user_id. There are NO
--     public/permissive policies. Never trust user_id from the client alone.
-- This file does NOT alter 20260827124604_atomic_ai_usage.sql,
-- 20260827124605_founder_ai_limits.sql or 20260827124606_founder_admin.sql.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) watering_schedules
-- ----------------------------------------------------------------------------
create table if not exists public.watering_schedules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  plant_id uuid not null,
  interval_days integer,
  min_interval_days integer,
  max_interval_days integer,
  reminder_enabled boolean not null default true,
  reminder_time time,
  next_watering_at timestamptz,
  last_watered_at timestamptz,
  source text not null default 'default'
    check (source in ('ai', 'user', 'default', 'adaptive')),
  ai_recommendation text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- FK: a schedule belongs to exactly one plant.
  constraint watering_schedules_plant_id_fkey
    foreign key (plant_id) references public.plants(id) on delete cascade,

  -- One active schedule per plant.
  constraint watering_schedules_plant_id_key unique (plant_id)
);

-- Indexes for the common access path: everything scoped to the owner.
create index if not exists watering_schedules_user_id_idx
  on public.watering_schedules (user_id);
create index if not exists watering_schedules_next_watering_at_idx
  on public.watering_schedules (next_watering_at);

-- RLS: owner-only.
alter table public.watering_schedules enable row level security;

-- Owner can read its own schedules.
drop policy if exists "watering_schedules_select_own" on public.watering_schedules;
create policy "watering_schedules_select_own" on public.watering_schedules
  for select to authenticated
  using (auth.uid() = user_id);

-- Owner can insert its own schedules (always force user_id = auth.uid()).
drop policy if exists "watering_schedules_insert_own" on public.watering_schedules;
create policy "watering_schedules_insert_own" on public.watering_schedules
  for insert to authenticated
  with check (auth.uid() = user_id);

-- Owner can update its own schedules (row must belong to the owner).
drop policy if exists "watering_schedules_update_own" on public.watering_schedules;
create policy "watering_schedules_update_own" on public.watering_schedules
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Owner can delete its own schedules.
drop policy if exists "watering_schedules_delete_own" on public.watering_schedules;
create policy "watering_schedules_delete_own" on public.watering_schedules
  for delete to authenticated
  using (auth.uid() = user_id);

-- ----------------------------------------------------------------------------
-- 2) watering_logs
-- ----------------------------------------------------------------------------
create table if not exists public.watering_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  plant_id uuid not null,
  watered_at timestamptz not null default now(),
  interval_before_days integer,
  ai_recommended_interval_days integer,
  notes text,
  created_at timestamptz not null default now(),

  constraint watering_logs_plant_id_fkey
    foreign key (plant_id) references public.plants(id) on delete cascade
);

-- Indexes: history is read chronologically per plant, scoped by owner.
create index if not exists watering_logs_user_id_idx
  on public.watering_logs (user_id);
create index if not exists watering_logs_plant_id_watered_at_idx
  on public.watering_logs (plant_id, watered_at desc);

-- RLS: owner-only.
alter table public.watering_logs enable row level security;

drop policy if exists "watering_logs_select_own" on public.watering_logs;
create policy "watering_logs_select_own" on public.watering_logs
  for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "watering_logs_insert_own" on public.watering_logs;
create policy "watering_logs_insert_own" on public.watering_logs
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "watering_logs_update_own" on public.watering_logs;
create policy "watering_logs_update_own" on public.watering_logs
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "watering_logs_delete_own" on public.watering_logs;
create policy "watering_logs_delete_own" on public.watering_logs
  for delete to authenticated
  using (auth.uid() = user_id);

-- Owner-scoped seed helper index on user_id for dashboard aggregates.
create index if not exists watering_logs_plant_idx on public.watering_logs (plant_id);
