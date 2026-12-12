create or replace function public.get_marketplace_checkout_enabled()
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare v_enabled boolean;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select (enabled and sbp_phone <> '') into v_enabled from public.marketplace_settings where id = true;
  return coalesce(v_enabled, false);
end;
$$;
revoke all on function public.get_marketplace_checkout_enabled() from public, anon;
grant execute on function public.get_marketplace_checkout_enabled() to authenticated;

create or replace function public.archive_marketplace_listing(p_listing_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.marketplace_listings l
     set status = 'removed', updated_at = now()
   where l.id = p_listing_id and l.user_id = auth.uid() and l.status = 'active'
     and not exists (
       select 1 from public.marketplace_orders o
       where o.listing_id = l.id and o.status in ('seller_pending','awaiting_fee_payment','payment_pending_review','contacts_released','in_progress')
     );
  if not found then raise exception 'LISTING_CANNOT_BE_ARCHIVED'; end if;
end;
$$;
