-- ============================================================================
-- Migration: fix_consume_ai_usage_ambiguous
-- Purpose:
--   Fix production error 42702 "column reference "scan_count" is ambiguous"
--   inside public.consume_ai_usage(...).
--
-- Root cause:
--   The RPC is declared `returns table(allowed, remaining, scan_count,
--   chat_count, plan, ai_limit)` — so scan_count / chat_count are OUT
--   parameters. Inside the body those same identifiers are also used as
--   TABLE COLUMNS of public.ai_usage (INSERT ... RETURNING scan_count,
--   UPDATE SET scan_count = coalesce(scan_count,...), RETURNING scan_count).
--   Where both the OUT param and the table column are in scope at once,
--   PostgreSQL reports 42702 (ambiguous column reference).
--
-- Fix:
--   Qualify the real table columns through an explicit alias (au) so the
--   reference is unambiguous. Business logic, plans (free/pro/master_pro),
--   atomicity and the RPC signature are preserved unchanged.
-- ============================================================================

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
  -- Columns are qualified via alias au to avoid ambiguity with OUT params.
  insert into public.ai_usage as au (user_id, period, scan_count, chat_count, created_at, updated_at)
  values (p_user_id, v_period, 0, 0, now(), now())
  on conflict (user_id, period)
  do update set updated_at = now()
  returning au.scan_count, au.chat_count into v_scan, v_chat;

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
    update public.ai_usage as au
       set scan_count = coalesce(au.scan_count, 0) + 1,
           updated_at = now()
     where au.user_id = p_user_id and au.period = v_period
     returning au.scan_count, au.chat_count into v_scan, v_chat;
  elsif p_action = 'chat' then
    update public.ai_usage as au
       set chat_count = coalesce(au.chat_count, 0) + 1,
           updated_at = now()
     where au.user_id = p_user_id and au.period = v_period
     returning au.scan_count, au.chat_count into v_scan, v_chat;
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
