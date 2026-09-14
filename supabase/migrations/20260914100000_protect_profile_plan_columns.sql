-- FINAL SECURITY QA fix (payments / AI limits).
--
-- public.profiles.plan and public.profiles.ai_limit_override are the
-- server-side source of truth used by public.consume_ai_usage():
--   * plan in ('pro','master_pro')           -> unlimited AI, no credits spent
--   * ai_limit_override                      -> the free monthly quota
-- The existing profiles_update_own / profiles_insert_own RLS policies are only
-- row-scoped (auth.uid() = id), so they allow an authenticated user to PATCH or
-- UPSERT their OWN row with plan='master_pro' / ai_limit_override=100000 and
-- grant themselves unlimited AI without paying, bypassing payment_requests,
-- ai_credit_balances and ai_entitlements entirely.
--
-- These two columns may only be written by privileged roles:
--   * 'postgres'      - inside the SECURITY DEFINER admin RPCs
--                       (admin_set_user_plan, admin_set_user_limit,
--                        admin_set_ai_limit_with_audit, handle_new_user)
--   * 'service_role'  - trusted edge functions
-- Browser traffic runs as 'authenticated'/'anon' and is rejected.
--
-- SECURITY INVOKER is required: current_user must stay the writing role.
create or replace function public.protect_profile_plan_columns()
returns trigger language plpgsql security invoker set search_path = pg_catalog, public as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'INSERT' then
    -- Also covers PostgREST upsert (INSERT .. ON CONFLICT DO UPDATE), which
    -- fires BEFORE INSERT triggers but no UPDATE trigger.
    if coalesce(new.plan, 'free') <> 'free' or new.ai_limit_override is not null then
      raise exception 'PERMISSION_DENIED';
    end if;
    return new;
  end if;
  if new.plan is distinct from old.plan
     or new.ai_limit_override is distinct from old.ai_limit_override then
    raise exception 'PERMISSION_DENIED';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_plan_guard on public.profiles;
create trigger profiles_plan_guard
  before insert or update on public.profiles
  for each row execute function public.protect_profile_plan_columns();