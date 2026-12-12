-- OrchiLife RBAC v1: owner-controlled staff roles, preserving Supabase Auth and existing RLS.
create table if not exists public.admin_role_assignments (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('administrator', 'moderator')),
  assigned_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_role_assignments enable row level security;
revoke all on public.admin_role_assignments from public, anon, authenticated;

-- Owner identity continues to come from trusted app_metadata via is_founder().
-- Owner is deliberately not stored as an assignable staff role.

create or replace function public.admin_role_status()
returns table(role text, is_owner boolean)
language plpgsql stable security definer
set search_path = pg_catalog, public
as $$
declare v_role text;
begin
  if auth.uid() is null then raise exception 'AUTHENTICATION_REQUIRED'; end if;
  if public.is_founder() then
    return query select 'owner'::text, true;
    return;
  end if;
  select a.role into v_role from public.admin_role_assignments a where a.user_id = auth.uid();
  return query select coalesce(v_role, 'user')::text, false;
end;
$$;
revoke all on function public.admin_role_status() from public, anon;
grant execute on function public.admin_role_status() to authenticated, service_role;

create or replace function public.admin_assign_role(p_user_id uuid, p_role text)
returns void
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_old text;
begin
  if auth.uid() is null or not public.is_founder() then raise exception 'OWNER_REQUIRED'; end if;
  if p_user_id is null or p_user_id = auth.uid() then raise exception 'INVALID_TARGET_USER'; end if;
  if p_role is not null and p_role not in ('administrator', 'moderator') then raise exception 'INVALID_ROLE'; end if;
  if exists (
    select 1 from auth.users u
    where u.id = p_user_id and u.raw_app_meta_data ->> 'is_founder' = 'true'
  ) then raise exception 'OWNER_ROLE_IS_IMMUTABLE'; end if;
  select role into v_old from public.admin_role_assignments where user_id = p_user_id;
  if p_role is null then
    delete from public.admin_role_assignments where user_id = p_user_id;
  else
    insert into public.admin_role_assignments(user_id, role, assigned_by, updated_at)
    values(p_user_id, p_role, auth.uid(), now())
    on conflict(user_id) do update
      set role = excluded.role, assigned_by = excluded.assigned_by, updated_at = now();
  end if;
  insert into public.founder_audit_log(founder_id, action, target_user_id, old_value, new_value)
  values(auth.uid(), 'assign_admin_role', p_user_id, v_old, coalesce(p_role, 'user'));
end;
$$;
revoke all on function public.admin_assign_role(uuid, text) from public, anon;
grant execute on function public.admin_assign_role(uuid, text) to authenticated, service_role;

create or replace function public.admin_list_role_assignments()
returns table(user_id uuid, email text, role text, assigned_at timestamptz)
language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  if auth.uid() is null or not public.is_founder() then raise exception 'OWNER_REQUIRED'; end if;
  return query
    select a.user_id, u.email::text, a.role, a.created_at
    from public.admin_role_assignments a
    join auth.users u on u.id = a.user_id
    order by a.created_at desc;
end;
$$;
revoke all on function public.admin_list_role_assignments() from public, anon;
grant execute on function public.admin_list_role_assignments() to authenticated, service_role;

create or replace function public.is_admin_authorized()
returns boolean
language plpgsql security definer
set search_path = pg_catalog, public
as $$
declare v_role text; v_grant text; v_hash text;
begin
  if public.is_founder() then return true; end if;
  if auth.uid() is null then return false; end if;
  select a.role into v_role from public.admin_role_assignments a where a.user_id = auth.uid();
  if v_role <> 'administrator' then return false; end if;
  v_grant := current_setting('request.headers', true)::jsonb ->> 'x-admin-grant';
  if v_grant is null or length(v_grant) < 32 then return false; end if;
  v_hash := encode(extensions.digest(v_grant, 'sha256'), 'hex');
  return public.admin_grant_valid_current(v_hash);
exception when others then return false;
end;
$$;
revoke all on function public.is_admin_authorized() from public, anon, authenticated;
grant execute on function public.is_admin_authorized() to service_role;

-- Preserve the founder status RPC for older clients.
create or replace function public.admin_founder_status()
returns table(is_founder boolean)
language plpgsql security definer
set search_path = pg_catalog, public
as $$
begin
  return query select public.is_founder();
end;
$$;
revoke all on function public.admin_founder_status() from public, anon;
grant execute on function public.admin_founder_status() to authenticated, service_role;
