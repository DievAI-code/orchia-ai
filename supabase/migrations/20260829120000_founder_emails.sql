-- ============================================================================
-- Migration: founder_emails
-- Purpose: Grant Founder status to exactly two authorized founder emails:
--            * katsolomatina@inbox.ru
--            * dmitry.diev@gmail.com
-- Both accounts receive IDENTICAL Founder permissions after sign-in.
-- ----------------------------------------------------------------------------
-- Implementation notes:
--   * This REUSES the existing Founder detection (public.is_founder()) and does
--     NOT create a separate auth system, change tables, RLS policies, the Auth
--     provider, registration, or Founder Console.
--   * Founder identity is resolved SERVER-SIDE from auth.users (never trusted
--     from the client). Founder access is granted when either:
--        a) the user's raw_app_meta_data ->> 'is_founder' = 'true', OR
--        b) the user's email is one of the two authorized founder emails above.
--   * Every SECURITY DEFINER admin RPC (admin_* ) already calls public.is_founder(),
--     so this single change enforces Founder authorization everywhere.
--   * Plain `create or replace` — an idempotent function redefinition, not a
--     schema/table/RLS change.
-- ============================================================================

create or replace function public.is_founder()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  return (
    coalesce(
      (select (raw_app_meta_data ->> 'is_founder')::boolean
         from auth.users where id = auth.uid()),
      false
    )
    or
    exists (
      select 1
        from auth.users u
       where u.id = auth.uid()
         and lower(coalesce(u.raw_user_meta_data ->> 'email', u.email)) in (
           'katsolomatina@inbox.ru',
           'dmitry.diev@gmail.com'
         )
    )
  );
end;
$$;

-- Permissions unchanged: the function keeps its existing grants (authenticated
-- and service_role may execute; anon cannot). No RLS / table changes.
