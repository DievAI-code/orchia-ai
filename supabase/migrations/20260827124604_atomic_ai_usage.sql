-- ============================================================================
-- Migration: atomic_ai_usage
-- Purpose: server-authoritative, atomic AI usage reservation (check-and-increment).
-- Rules:
--   * Free users: max 15 AI operations per calendar month (scan_count + chat_count).
--   * Pro users: unlimited (Usage still recorded for statistics, never blocking).
--   * reserve happens BEFORE the Gemini call to prevent parallel requests from
--     bypassing the 15-limit.
--   * Unknown actions and un-authenticated/reserved tricks are rejected.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1) RPC: public.consume_ai_usage(p_user_id, p_action)
--    The period is computed on the server (UTC) and is NEVER trusted from the
--    client. The plan is resolved internally from public.profiles.
-- ----------------------------------------------------------------------------
create or replace function public.consume_ai_usage(
  p_user_id uuid,
  p_action text
)
returns table (
  allowed boolean,
  remaining integer,
  scan_count integer,
  chat_count integer,
  plan text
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
  v_client_uid uuid;
  v_limit integer := 15;
  v_is_free boolean;
begin
  -- Resolve the caller's authenticated user id from the JWT (auth.uid()).
  -- This is the SERVER's view of who is calling; never trust p_user_id alone.
  v_client_uid := auth.uid();

  -- SECURITY: for authenticated, non-service-role callers the function must only
  -- ever act on the caller's own row. If auth.uid() is available (RPC invoked by a
  -- normal authenticated user) and it disagrees with p_user_id, reject.
  -- Service-role / SECURITY DEFINER server calls (edge function with service key)
  -- carry no auth.uid() (NULL); in that case the caller is the trusted backend and
  -- p_user_id (already derived from a validated JWT inside the edge function) is used.
  if v_client_uid is not null and v_client_uid <> p_user_id then
    raise exception 'PERMISSION_DENIED';
  end if;

  -- Resolve current period and upsert the usage row atomically (INSERT ... ON CONFLICT).
  insert into public.ai_usage (user_id, period, scan_count, chat_count, created_at, updated_at)
  values (p_user_id, v_period, 0, 0, now(), now())
  on conflict (user_id, period)
  do update set updated_at = now()
  returning scan_count, chat_count into v_scan, v_chat;

  -- Resolve plan from profiles. Real tariff values are 'free' and 'pro'.
  select coalesce(p.plan, 'free')
    into v_plan
    from public.profiles p
   where p.id = p_user_id;

  v_is_free := (v_plan <> 'pro');

  if v_is_free then
    -- Free tier: block once scan + chat reach the monthly limit. Do NOT increment.
    if (coalesce(v_scan, 0) + coalesce(v_chat, 0)) >= v_limit then
      return query
        select false, greatest(0, v_limit - (coalesce(v_scan,0) + coalesce(v_chat,0))),
               coalesce(v_scan, 0), coalesce(v_chat, 0), v_plan;
      return;
    end if;
  end if;

  -- ATOMIC increment of the requested counter.
  -- Happens in a single UPDATE statement so concurrent calls cannot double-spend.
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
    -- Unknown paid action: reject rather than allowing an unknown category to
    -- bypass or wrongly consume the limit.
    raise exception 'INVALID_ACTION: p_action="%", must be "scan" or "chat"', p_action;
  end if;

  -- Determine remaining limit from the server's authoritative plan.
  if v_is_free then
    return query
      select true,
             greatest(0, v_limit - (coalesce(v_scan,0) + coalesce(v_chat,0))),
             coalesce(v_scan, 0), coalesce(v_chat, 0), v_plan;
    return;
  else
    -- Pro: unlimited. Return remaining as NULL; keep counters as is.
    return query
      select true, null::integer,
             coalesce(v_scan, 0), coalesce(v_chat, 0), v_plan;
    return;
  end if;
end;
$$;


-- ----------------------------------------------------------------------------
-- 2) SECURITY: harden RLS + grants on ai_usage.
--    After the backend is switched to the RPC, the client must NOT be able to
--    INSERT/UPDATE/DELETE its own usage rows. Reads (SELECT own rows) are kept.
-- ----------------------------------------------------------------------------
alter table public.ai_usage enable row level security;

-- Drop any pre-existing permissive policies to avoid policy stacking.
drop policy if exists "ai_usage_select_own" on public.ai_usage;
drop policy if exists "ai_usage_insert_own" on public.ai_usage;
drop policy if exists "ai_usage_update_own" on public.ai_usage;
drop policy if exists "ai_usage_delete_own" on public.ai_usage;
drop policy if exists "ai_usage_select" on public.ai_usage;
drop policy if exists "ai_usage_insert" on public.ai_usage;
drop policy if exists "ai_usage_update" on public.ai_usage;
drop policy if exists "ai_usage_delete" on public.ai_usage;

-- SELECT: each authenticated user may read ONLY their own usage rows.
create policy "ai_usage_select_own" on public.ai_usage
  for select
  to authenticated
  using (auth.uid() = user_id);

-- No INSERT / UPDATE / DELETE policies for authenticated:
-- the client can never modify usage directly. Only the SECURITY DEFINER RPC
-- (executed as the function owner / via service role) mutates the table.

-- ----------------------------------------------------------------------------
-- 3) RPC permissions: hide from anon, allow authenticated (self) + service_role.
-- ----------------------------------------------------------------------------
revoke all on function public.consume_ai_usage(uuid, text) from public, anon;
grant execute on function public.consume_ai_usage(uuid, text) to authenticated, service_role;

