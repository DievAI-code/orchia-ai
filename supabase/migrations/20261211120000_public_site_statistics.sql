-- Public aggregate community statistics and authenticated member presence.
-- This migration is intentionally staged in Git only; do not apply to production
-- until the owner explicitly approves the database change.

alter table public.profiles
  add column if not exists last_seen_at timestamptz;

create or replace function public.ping_user_presence()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  update public.profiles
  set last_seen_at = pg_catalog.now()
  where id = auth.uid();
end;
$$;

revoke all on function public.ping_user_presence() from public, anon;
grant execute on function public.ping_user_presence() to authenticated;

create or replace function public.get_public_site_stats()
returns table (
  registered_users bigint,
  online_users bigint,
  new_users_30d bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    count(*)::bigint,
    count(*) filter (
      where p.last_seen_at >= pg_catalog.now() - interval '15 minutes'
    )::bigint,
    count(*) filter (
      where p.created_at >= pg_catalog.now() - interval '30 days'
    )::bigint
  from public.profiles as p;
$$;

revoke all on function public.get_public_site_stats() from public;
grant execute on function public.get_public_site_stats() to anon, authenticated;
