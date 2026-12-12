create or replace function public.get_marketplace_commission()
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_fee integer;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select commission_kopecks into v_fee from public.marketplace_settings where id = true;
  return coalesce(v_fee, 9900);
end;
$$;
revoke all on function public.get_marketplace_commission() from public, anon;
grant execute on function public.get_marketplace_commission() to authenticated;
