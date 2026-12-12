alter table public.marketplace_listings
  drop constraint if exists marketplace_listings_sale_price_positive_check;
alter table public.marketplace_listings
  add constraint marketplace_listings_sale_price_positive_check
  check (listing_type = 'exchange' or price > 0);

create or replace function public.create_marketplace_order(p_listing_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user uuid := auth.uid(); v_listing public.marketplace_listings%rowtype; v_fee integer; v_order_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_listing from public.marketplace_listings where id = p_listing_id and status = 'active' for update;
  if not found then raise exception 'LISTING_NOT_AVAILABLE'; end if;
  if v_listing.user_id = v_user then raise exception 'CANNOT_BUY_OWN_LISTING'; end if;
  if v_listing.listing_type not in ('sale','sale_or_exchange') then raise exception 'LISTING_NOT_FOR_SALE'; end if;
  if v_listing.currency <> 'RUB' or v_listing.price <= 0 then raise exception 'SALE_REQUIRES_POSITIVE_RUB_PRICE'; end if;
  if exists (select 1 from public.marketplace_orders o where o.listing_id = v_listing.id and o.buyer_id = v_user
    and o.status in ('seller_pending','awaiting_fee_payment','payment_pending_review','contacts_released','in_progress')) then
    raise exception 'ORDER_ALREADY_EXISTS';
  end if;
  select commission_kopecks into v_fee from public.marketplace_settings
    where id = true and enabled = true and sbp_phone <> '';
  if v_fee is null then raise exception 'MARKETPLACE_PAYMENTS_NOT_CONFIGURED'; end if;
  insert into public.marketplace_orders (listing_id,buyer_id,seller_id,price_snapshot,currency_snapshot,commission_kopecks)
  values (v_listing.id,v_user,v_listing.user_id,v_listing.price,'RUB',v_fee) returning id into v_order_id;
  return v_order_id;
end; $$;
