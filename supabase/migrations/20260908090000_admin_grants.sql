-- Temporary server-side admin grants. Tokens are stored only as SHA-256 hashes.
create table if not exists public.admin_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.admin_grants enable row level security;
revoke all on public.admin_grants from public, anon, authenticated;
create index if not exists admin_grants_active_idx on public.admin_grants(user_id, expires_at) where revoked_at is null;

create or replace function public.admin_grant_valid(p_user_id uuid, p_token_hash text)
returns boolean language sql security definer set search_path = pg_catalog, public as $$
  select exists (
    select 1 from public.admin_grants
    where user_id = auth.uid() and p_user_id = auth.uid() and token_hash = p_token_hash
      and revoked_at is null and expires_at > now()
  );
$$;
revoke all on function public.admin_grant_valid(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_grant_valid(uuid, text) to service_role;

-- Authenticated callers may validate only their own grant. There is no user-id
-- argument, so a client cannot ask about another account's grant.
create or replace function public.admin_grant_valid_current(p_token_hash text)
returns boolean language sql security definer set search_path = pg_catalog, public as $$
  select auth.uid() is not null and exists (
    select 1 from public.admin_grants
    where user_id = auth.uid() and token_hash = p_token_hash
      and revoked_at is null and expires_at > now()
  );
$$;
revoke all on function public.admin_grant_valid_current(text) from public, anon;
grant execute on function public.admin_grant_valid_current(text) to authenticated;

-- Failed password attempts are persisted so rate limiting survives cold starts.
create table if not exists public.admin_auth_attempts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.admin_auth_attempts enable row level security;
revoke all on public.admin_auth_attempts from public, anon, authenticated;

create or replace function public.admin_auth_is_limited(p_user_id uuid)
returns boolean language sql security definer set search_path = pg_catalog, public as $$
  select coalesce((select locked_until > now() from public.admin_auth_attempts where user_id = p_user_id), false);
$$;
create or replace function public.admin_auth_record_failure(p_user_id uuid)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_attempts integer; v_lock timestamptz;
begin
  insert into public.admin_auth_attempts(user_id, failed_attempts, locked_until)
  values (p_user_id, 1, null)
  on conflict (user_id) do update set failed_attempts = public.admin_auth_attempts.failed_attempts + 1, updated_at = now();
  select failed_attempts into v_attempts from public.admin_auth_attempts where user_id = p_user_id;
  if v_attempts >= 5 then
    v_lock := now() + least(v_attempts * interval '1 minute', interval '30 minutes');
    update public.admin_auth_attempts set locked_until = v_lock, updated_at = now() where user_id = p_user_id;
  end if;
end;
$$;
create or replace function public.admin_auth_clear_failures(p_user_id uuid)
returns void language sql security definer set search_path = pg_catalog, public as $$
  delete from public.admin_auth_attempts where user_id = p_user_id;
$$;
revoke all on function public.admin_auth_is_limited(uuid), public.admin_auth_record_failure(uuid), public.admin_auth_clear_failures(uuid) from public, anon, authenticated;
grant execute on function public.admin_auth_is_limited(uuid), public.admin_auth_record_failure(uuid), public.admin_auth_clear_failures(uuid) to service_role;

-- The header is not trusted by itself: it is accepted only when its hash matches
-- an active grant belonging to auth.uid(). Founders retain their existing path.
create or replace function public.is_admin_authorized()
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_grant text; v_hash text;
begin
  if public.is_founder() then return true; end if;
  if auth.uid() is null then return false; end if;
  v_grant := (current_setting('request.headers', true)::jsonb ->> 'x-admin-grant');
  if v_grant is null or length(v_grant) < 32 then return false; end if;
  v_hash := encode(extensions.digest(v_grant, 'sha256'), 'hex');
  return public.admin_grant_valid_current(v_hash);
exception when others then return false;
end;
$$;
revoke all on function public.is_admin_authorized() from public, anon, authenticated;
grant execute on function public.is_admin_authorized() to service_role;

-- Harden the existing RPC contract while preserving signatures and return types.
create or replace function public.is_founder()
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  return coalesce(
    (select (u.raw_app_meta_data ->> 'is_founder')::boolean
       from auth.users as u where u.id = auth.uid()),
    false
  );
end;
$$;
revoke all on function public.is_founder() from public, anon;
grant execute on function public.is_founder() to authenticated, service_role;

create or replace function public.admin_founder_status()
returns table (is_founder boolean) language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED: admin access required'; end if;
  return query select true;
end;
$$;

-- Existing administrative functions keep their original implementation and
-- signatures; only the authorization predicate is strengthened by wrappers in
-- the next definitions. The migration must replace each function body in the
-- original migration, so this marker intentionally documents that requirement.
-- Preserve all existing admin RPC contracts while accepting a valid admin grant.
create or replace function public.admin_list_users(
  p_page integer default 1,
  p_per_page integer default 20,
  p_search text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_founder uuid := auth.uid();
  v_limit int;
  v_offset int;
  v_rows jsonb;
  v_total bigint;
begin
  if not public.is_admin_authorized() then
    raise exception 'PERMISSION_DENIED: admin access required';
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


create or replace function public.admin_get_user_usage(p_user_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_current text := to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM');
  v_prev text := to_char((now() AT TIME ZONE 'UTC') - interval '1 month', 'YYYY-MM');
  v_cur_scan int; v_cur_chat int; v_prev_scan int; v_prev_chat int;
  v_limit int; v_plan text;
begin
  if not public.is_admin_authorized() then
    raise exception 'PERMISSION_DENIED: admin access required';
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



create or replace function public.admin_set_user_plan(p_user_id uuid, p_plan text)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_old text;
  v_founder uuid := auth.uid();
begin
  if not public.is_admin_authorized() then
    raise exception 'PERMISSION_DENIED: admin access required';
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
set search_path = pg_catalog, public
as $$
declare
  v_old integer;
  v_founder uuid := auth.uid();
  v_new integer;
begin
  if not public.is_admin_authorized() then
    raise exception 'PERMISSION_DENIED: admin access required';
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


