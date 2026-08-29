-- ============================================================================
-- Migration: founder_admin
-- Purpose: Server-side Founder administration.
--   * Founder identity is resolved from auth.users.app_metadata (is_founder),
--     set once server-side / via Supabase Auth Dashboard (never by the client).
--   * Admin RPCs are SECURITY DEFINER and reject any non-founder caller.
--   * Admin RPCs allow the Founder to:
--       - list users (email, plan, custom limit, usage) with pagination/search
--       - read a user's AI usage
--       - set a user's plan (free / pro / master_pro)
--       - set a user's custom AI limit
--   * Every administrative change is recorded in founder_audit_log.
--   * The client NEVER passes founder status or arbitrary SQL.
-- This file does NOT alter 20260827124604_atomic_ai_usage.sql.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- Founder detection: app_metadata->>'is_founder' = 'true'
-- ----------------------------------------------------------------------------
create or replace function public.is_founder()
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  return coalesce(
    (select (raw_app_meta_data ->> 'is_founder')::boolean
       from auth.users where id = auth.uid()),
    false
  );
end;
$$;

-- ----------------------------------------------------------------------------
-- Audit log table (only the SECURITY DEFINER RPCs may write to it; no client
-- access). Never stores passwords, tokens, or secrets.
-- ----------------------------------------------------------------------------
create table if not exists public.founder_audit_log (
  id uuid primary key default gen_random_uuid(),
  founder_id uuid not null,
  action text not null,
  target_user_id uuid,
  old_value text,
  new_value text,
  created_at timestamptz not null default now()
);

alter table public.founder_audit_log enable row level security;
-- No policies: neither anon nor authenticated can read/write it directly.
-- Only SECURITY DEFINER functions (running as owner / service role) access it.

-- Grants: founder-check + admin functions are invocable by authenticated and
-- service_role; hidden from anon.
revoke all on function public.is_founder() from public, anon;
grant execute on function public.is_founder() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- admin_founder_status() -> { is_founder }
-- Safe "am I the founder" check for the client route guard.
-- ----------------------------------------------------------------------------
create or replace function public.admin_founder_status()
returns table (is_founder boolean)
language plpgsql
security definer
set search_path = public
as $$
begin
  return query select public.is_founder();
end;
$$;
revoke all on function public.admin_founder_status() from public, anon;
grant execute on function public.admin_founder_status() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- admin_list_users(p_page, p_per_page, p_search) -> JSONB
-- Returns only safe fields. Paginated (default 20/page) to avoid loading
-- thousands of rows. Founder only.
-- ----------------------------------------------------------------------------
create or replace function public.admin_list_users(
  p_page integer default 1,
  p_per_page integer default 20,
  p_search text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_founder uuid := auth.uid();
  v_limit int;
  v_offset int;
  v_rows jsonb;
  v_total bigint;
begin
  if not public.is_founder() then
    raise exception 'PERMISSION_DENIED: founder access required';
  end if;

  v_limit := greatest(1, least(p_per_page, 100));
  v_offset := greatest(0, (coalesce(p_page, 1) - 1)) * v_limit;

  select count(*) into v_total
    from auth.users u
   where coalesce(p_search, '') = ''
      or u.email ilike '%' || p_search || '%'
      or u.id::text ilike '%' || p_search || '%';

  select coalesce(jsonb_agg(row_to_json(t) order by t.created_at desc), '[]'::jsonb)
    into v_rows
    from (
      select
        u.id as user_id,
        u.email as email,
        u.created_at as created_at,
        p.plan as plan,
        p.ai_limit_override as ai_limit_override,
        coalesce(
          (select sum(coalesce(a.scan_count,0) + coalesce(a.chat_count,0))
             from public.ai_usage a
            where a.user_id = u.id and a.period = to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM')),
          0
        ) as current_usage,
        coalesce(p.ai_limit_override, 15) as effective_limit,
        case when p.plan in ('pro','master_pro') then true else false end as is_premium
      from auth.users u
      left join public.profiles p on p.id = u.id
     where coalesce(p_search, '') = ''
        or u.email ilike '%' || p_search || '%'
        or u.id::text ilike '%' || p_search || '%'
     order by u.created_at desc
     limit v_limit offset v_offset
    ) t;

  return jsonb_build_object(
    'rows', v_rows,
    'total', v_total,
    'page', coalesce(p_page, 1),
    'per_page', v_limit
  );
end;
$$;
revoke all on function public.admin_list_users(integer, integer, text) from public, anon;
grant execute on function public.admin_list_users(integer, integer, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- admin_get_user_usage(p_user_id) -> JSONB (current & last periods)
-- Founder only.
-- ----------------------------------------------------------------------------
create or replace function public.admin_get_user_usage(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_current text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM');
  v_prev text := to_char((now() AT TIME ZONE 'UTC') - interval '1 month', 'YYYY-MM');
  v_cur_scan int; v_cur_chat int; v_prev_scan int; v_prev_chat int;
  v_limit int; v_plan text;
begin
  if not public.is_founder() then
    raise exception 'PERMISSION_DENIED: founder access required';
  end if;

  select coalesce(scan_count,0), coalesce(chat_count,0) into v_cur_scan, v_cur_chat
    from public.ai_usage where user_id = p_user_id and period = v_current;
  select coalesce(scan_count,0), coalesce(chat_count,0) into v_prev_scan, v_prev_chat
    from public.ai_usage where user_id = p_user_id and period = v_prev;

  select coalesce(plan,'free'), coalesce(ai_limit_override, 15) into v_plan, v_limit
    from public.profiles where id = p_user_id;

  return jsonb_build_object(
    'user_id', p_user_id,
    'current_month', v_current,
    'scan_count', v_cur_scan,
    'chat_count', v_cur_chat,
    'total_used', v_cur_scan + v_cur_chat,
    'limit', v_limit,
    'plan', v_plan
  );
end;
$$;
revoke all on function public.admin_get_user_usage(uuid) from public, anon;
grant execute on function public.admin_get_user_usage(uuid) to authenticated, service_role;


-- ----------------------------------------------------------------------------
-- admin_set_user_plan(p_user_id, p_plan) -> void
-- Founder only. Validates the requested plan against the allowed set.
-- Records an audit entry.
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_user_plan(p_user_id uuid, p_plan text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old text;
  v_founder uuid := auth.uid();
begin
  if not public.is_founder() then
    raise exception 'PERMISSION_DENIED: founder access required';
  end if;

  if p_plan not in ('free', 'pro', 'master_pro') then
    raise exception 'INVALID_PLAN: allowed plans are free/pro/master_pro';
  end if;

  select coalesce(plan, 'free') into v_old
    from public.profiles where id = p_user_id;

  insert into public.profiles (id, plan, updated_at)
  values (p_user_id, p_plan, now())
  on conflict (id) do update set plan = excluded.plan, updated_at = now();

  insert into public.founder_audit_log (founder_id, action, target_user_id, old_value, new_value)
  values (v_founder, 'set_plan', p_user_id, v_old, p_plan);
end;
$$;
revoke all on function public.admin_set_user_plan(uuid, text) from public, anon;
grant execute on function public.admin_set_user_plan(uuid, text) to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- admin_set_user_limit(p_user_id, p_limit) -> void
-- Founder only. Sets a custom AI limit for the user (>= 1).
-- NULL / invalid values fall back to the default (15).
-- Records an audit entry.
-- ----------------------------------------------------------------------------
create or replace function public.admin_set_user_limit(p_user_id uuid, p_limit integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_old integer;
  v_founder uuid := auth.uid();
  v_new integer;
begin
  if not public.is_founder() then
    raise exception 'PERMISSION_DENIED: founder access required';
  end if;

  select ai_limit_override into v_old
    from public.profiles where id = p_user_id;

  -- Sane validation: never negative, never above a hard cap.
  v_new := nullif(p_limit, -1); -- sentinel could be used by UI for "reset"
  if v_new is null or v_new < 1 then
    v_new := 15;
  end if;
  if v_new > 1000 then
    raise exception 'INVALID_LIMIT: limit too large';
  end if;

  update public.profiles
     set ai_limit_override = v_new,
         updated_at = now()
   where id = p_user_id;

  insert into public.founder_audit_log (founder_id, action, target_user_id, old_value, new_value)
  values (v_founder, 'set_limit', p_user_id, v_old::text, v_new::text);
end;
$$;
revoke all on function public.admin_set_user_limit(uuid, integer) from public, anon;
grant execute on function public.admin_set_user_limit(uuid, integer) to authenticated, service_role;

