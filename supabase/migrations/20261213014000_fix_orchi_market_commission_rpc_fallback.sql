create or replace function public.get_marketplace_commission()
returns integer
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
declare
  v_fee integer;
begin
  if auth.uid() is null then
    raise exception 'AUTH_REQUIRED';
  end if;
  select commission_kopecks into v_fee
    from public.marketplace_settings
   where id = true;
  return coalesce(v_fee, 15000);
end;
$function$;
