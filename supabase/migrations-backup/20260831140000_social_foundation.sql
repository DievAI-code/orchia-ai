-- ============================================================================
-- Migration: social_foundation
-- Purpose: Safe, idempotent foundation for the ORCHIA AI social layer WITHOUT
--          breaking existing Scanner / Doctor / Watering / Collection / Auth.
--
--   * Extends public.profiles: nickname, bio, visibility (+ unique nickname idx).
--   * Extends public.plants: visibility (private/public).
--   * Creates messaging: conversations / conversation_participants / messages.
--   * RLS: owner/member/public rules only. Founder/Admin security NOT touched.
--
-- Verified against src/integrations/supabase/types.ts:
--   public.profiles exists: id, name, avatar_url, plan, ai_limit_override,
--     created_at, updated_at.
--   public.plants exists: user_id, name, species, genus, variety, notes,
--     bloom_status, health_status, health_score, cover_image_url, acquired_at,
--     birth_date, created_at, updated_at.
-- Both tables' CREATE + RLS live outside the repo, so this file uses
-- ADD COLUMN IF NOT EXISTS and DROP POLICY IF EXISTS + CREATE POLICY (safe).
-- This file does NOT push/change data, and does NOT touch Founder/Admin.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) public.profiles — social identity columns
-- ----------------------------------------------------------------------------
alter table public.profiles
  add column if not exists nickname text,
  add column if not exists bio text,
  add column if not exists visibility text not null default 'public'
    check (visibility in ('public', 'private'));

-- Case-insensitive uniqueness: '@Dima' and '@dima' cannot both be taken.
-- Partial index: NULL nickname rows are ignored (user hasn't chosen yet).
create unique index if not exists profiles_nickname_key
  on public.profiles (lower(nickname))
  where nickname is not null;

-- Lookup by nickname for the public /u/:nickname route.
create index if not exists profiles_nickname_idx
  on public.profiles (nickname);

-- Nickname validation: only [a-z0-9_], 3-30 chars, stored WITHOUT '@'.
-- Case handling is enforced by the unique lower(nickname) index above, while
-- this CHECK enforces the character set + length at the storage layer.
-- Idempotent: the DO block skips adding the constraint if it already exists,
-- so re-running the migration (or pushing after a partial apply) is safe.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_nickname_format_check'
  ) then
    alter table public.profiles
      add constraint profiles_nickname_format_check
      check (nickname is null or nickname ~ '^[a-z0-9_]{3,30}$');
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2) public.plants — collection visibility
-- ----------------------------------------------------------------------------
alter table public.plants
  add column if not exists visibility text not null default 'private'
    check (visibility in ('public', 'private'));

create index if not exists plants_owner_visibility_idx
  on public.plants (user_id, visibility);

-- ----------------------------------------------------------------------------
-- 3) Messaging: conversations / participants / messages
-- ----------------------------------------------------------------------------
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null
    references public.conversations(id) on delete cascade,
  user_id uuid not null
    references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null
    references public.conversations(id) on delete cascade,
  sender_id uuid not null
    references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);

create index if not exists conversations_updated_at_idx
  on public.conversations (updated_at desc);
create index if not exists conversation_participants_user_idx
  on public.conversation_participants (user_id);
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);

-- ----------------------------------------------------------------------------
-- 4) RLS — social layer (owner/member/public). Founder/Admin security untouched.
-- ----------------------------------------------------------------------------
-- Enable RLS on the new messaging tables (profiles/plants RLS lives elsewhere).
alter table public.conversations                enable row level security;
alter table public.conversation_participants    enable row level security;
alter table public.messages                     enable row level security;

-- 4a) profiles: anyone (authenticated) can read PUBLIC profiles; owner can write.
--     Non-authenticated anon gets nothing (public pages are for signed-in users).
drop policy if exists "profiles_select_public"  on public.profiles;
drop policy if exists "profiles_insert_own"     on public.profiles;
drop policy if exists "profiles_update_own"     on public.profiles;
drop policy if exists "profiles_select_self"    on public.profiles;

create policy "profiles_select_public"
  on public.profiles for select
  to authenticated
  using (visibility = 'public' or id = auth.uid());

create policy "profiles_select_self"
  on public.profiles for select
  to authenticated
  using (id = auth.uid());

create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- 4b) plants: owner full access; public read only for visible plants of visible owners.
drop policy if exists "plants_select_public" on public.plants;

create policy "plants_select_public"
  on public.plants for select
  to authenticated
  using (
    user_id = auth.uid()
    or (
      visibility = 'public'
      and exists (
        select 1 from public.profiles p
        where p.id = plants.user_id
          and p.id <> auth.uid()
          and p.visibility = 'public'
      )
    )
  );

-- 4c) conversations: only participants can read.
drop policy if exists "conversations_select_member" on public.conversations;

create policy "conversations_select_member"
  on public.conversations for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = conversations.id
        and cp.user_id = auth.uid()
    )
  );

-- 4d) conversation_participants: member reads rows of own conversations; self-insert.
drop policy if exists "conversation_participants_select_member" on public.conversation_participants;
drop policy if exists "conversation_participants_insert_self"   on public.conversation_participants;

create policy "conversation_participants_select_member"
  on public.conversation_participants for select
  to authenticated
  using (
    user_id = auth.uid()
    or exists (
      select 1 from public.conversation_participants me
      where me.conversation_id = conversation_participants.conversation_id
        and me.user_id = auth.uid()
    )
  );

create policy "conversation_participants_insert_self"
  on public.conversation_participants for insert
  to authenticated
  with check (user_id = auth.uid());

-- 4e) messages: sender writes; members read.
drop policy if exists "messages_select_member" on public.messages;
drop policy if exists "messages_insert_own"    on public.messages;

create policy "messages_select_member"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  );

create policy "messages_insert_own"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  );
