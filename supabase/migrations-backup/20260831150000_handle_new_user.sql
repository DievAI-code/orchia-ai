-- ============================================================================
-- Migration: handle_new_user
-- Purpose: Guarantee that every new auth.users row gets a matching
--          public.profiles row (the Social Foundation depends on a profile
--          existing for every user). Idempotent — safe to re-run.
--
--   * SECURITY DEFINER function public.handle_new_user() creating a profile:
--       id         = NEW.id
--       name       = raw_user_meta_data->>'full_name' (fallback: email local-part)
--       avatar_url = raw_user_meta_data->>'avatar_url'
--       plan       = 'free'
--     with ON CONFLICT (id) DO NOTHING and set search_path = public.
--   * trigger on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW.
--   * Backfill existing auth.users that have no profiles row yet.
--
-- Does NOT modify existing profiles, existing plans, Founder RPC, is_founder(),
-- Auth UI, AI, Scanner, Doctor, Watering, Collection, or the social_foundation
-- migration. No data is changed for users who already have a profile.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) SECURITY DEFINER function
-- ----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, name, avatar_url, plan, updated_at, created_at)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(coalesce(new.email, ''), '@', 1)
    ),
    new.raw_user_meta_data ->> 'avatar_url',
    'free',
    now(),
    now()
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 2) Idempotent trigger
--    (no DROP here; create-or-replace the function, and attach the trigger only
--     if it does not already exist — avoids clobbering an existing trigger)
-- ----------------------------------------------------------------------------
do $$
begin
  if not exists (
    select 1
    from pg_trigger
    where tgname = 'on_auth_user_created'
      and tgrelid = 'auth.users'::regclass
  ) then
    create trigger on_auth_user_created
      after insert on auth.users
      for each row
      execute function public.handle_new_user();
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3) Backfill: create profiles for existing auth.users that don't have one.
--    Only inserts missing rows; never touches existing profiles or plans.
-- ----------------------------------------------------------------------------
insert into public.profiles (id, name, plan, updated_at, created_at)
select
  u.id,
  split_part(coalesce(u.email, ''), '@', 1),
  'free',
  now(),
  now()
from auth.users u
left join public.profiles p on p.id = u.id
where p.id is null
on conflict (id) do nothing;
