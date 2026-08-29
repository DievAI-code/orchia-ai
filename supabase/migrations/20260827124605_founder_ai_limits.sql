-- ============================================================================
-- Migration: founder_ai_limits
-- Purpose:
--   * Add per-user custom AI limit on public.profiles (ai_limit_override).
--     NULL means "use the default free limit".
--   * Extend consume_ai_usage to enforce the custom limit (server-side,
--     atomically) instead of a hard-coded 15. free/pro/master_pro semantics:
--       - pro / master_pro  -> unlimited
--       - free (incl. NULL) -> effective limit = coalesce(ai_limit_override, 15)
--   * Keeps the existing return shape (allowed, remaining, scan_count,
--     chat_count, plan) and adds an extra informative column ai_limit.
--     The edge function only reads allowed/remaining/plan/counts, so this is
--     backward compatible.
-- This file does NOT alter 20260827124604_atomic_ai_usage.sql.
-- ============================================================================

-- Custom per-user AI limit. NULL => default free limit (15).
alter table public.profiles
  add column if not exists ai_limit_override integer;

-- ----------------------------------------------------------------------------
-- consume_ai_usage(p_user_id, p_action)
-- Server-authoritative, atomic check-and-increment. Honours custom limits.
-- ----------------------------------------------------------------------------

-- The previous migration created consume_ai_usage with a RETURNS TABLE of
-- (allowed, remaining, scan_count, chat_count, plan). We are extending that
-- shape with ai_limit, and PostgreSQL forbids changing OUT parameters of an
-- existing function via CREATE OR REPLACE (SQLSTATE 42P13). Drop first, then
-- recreate with the new return shape.
drop function if exists public.consume_ai_usage(uuid, text);

create or replace function public.consume_ai_usage(
  p_user_id uuid,
  p_action text
)
returns table (
  allowed boolean,
  remaining integer,
  scan_count integer,
  chat_count integer,
  plan text,
  ai_limit integer
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_period text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM');
  v_plan text;
  v_scan integer;
  v_chat integer;
  v_custom_limit integer;
  v_limit integer := 15; -- default free limit
  v_client_uid uuid;
  v_total integer;
  v_is_unlimited boolean;
begin
  -- Server view of the caller; never trust p_user_id alone.
  v_client_uid := auth.uid();
  if v_client_uid is not null and v_client_uid <> p_user_id then
    raise exception 'PERMISSION_DENIED';
  end if;

  -- Upsert the usage row atomically (existing UNIQUE(user_id, period)).
  insert into public.ai_usage (user_id, period, scan_count, chat_count, created_at, updated_at)
  values (p_user_id, v_period, 0, 0, now(), now())
  on conflict (user_id, period)
  do update set updated_at = now()
  returning scan_count, chat_count into v_scan, v_chat;

  -- Resolve plan + optional custom limit from profiles.
  select coalesce(p.plan, 'free'), p.ai_limit_override
    into v_plan, v_custom_limit
    from public.profiles p
   where p.id = p_user_id;

  -- pro / master_pro are unlimited; everything else is free.
  v_is_unlimited := (v_plan = 'pro' or v_plan = 'master_pro');

  if not v_is_unlimited then
    -- Custom limit beats the default; enforce a sane lower bound of 1.
    v_limit := coalesce(v_custom_limit, 15);
    if v_limit < 1 then
      v_limit := 15;
    end if;
    v_total := coalesce(v_scan, 0) + coalesce(v_chat, 0);
    if v_total >= v_limit then
      -- Block. Do NOT increment.
      return query
        select false, greatest(0, v_limit - v_total),
               coalesce(v_scan, 0), coalesce(v_chat, 0), v_plan, v_limit;
      return;
    end if;
  end if;

  -- Atomic increment of the requested counter (single statement, no race).
  if p_action = 'scan' then
    update public.ai_usage
       set scan_count = coalesce(scan_count, 0) + 1,
           updated_at = now()
     where user_id = p_user_id and period = v_period
     returning scan_count, chat_count into v_scan, v_chat;
  elsif p_action = 'chat' then
    update public.ai_usage
       set chat_count = coalesce(chat_count, 0) + 1,
           updated_at = now()
     where user_id = p_user_id and period = v_period
     returning scan_count, chat_count into v_scan, v_chat;
  else
    raise exception 'INVALID_ACTION: p_action="%", must be "scan" or "chat"', p_action;
  end if;

  if v_is_unlimited then
    -- Pro: unlimited. remaining = NULL as an unlimited signal; allow always.
    return query
      select true, null::integer,
             coalesce(v_scan, 0), coalesce(v_chat, 0), v_plan, v_limit;
    return;
  else
    return query
      select true,
             greatest(0, v_limit - (coalesce(v_scan,0) + coalesce(v_chat,0))),
             coalesce(v_scan, 0), coalesce(v_chat, 0), v_plan, v_limit;
    return;
  end if;
end;
$$;

-- Keep RPC invocable by authenticated users (self) and the backend service role.
revoke all on function public.consume_ai_usage(uuid, text) from public, anon;
grant execute on function public.consume_ai_usage(uuid, text) to authenticated, service_role;
