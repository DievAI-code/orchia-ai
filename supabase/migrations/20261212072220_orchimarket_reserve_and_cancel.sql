create or replace function public.respond_marketplace_order(p_order_id uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_order public.marketplace_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found or v_order.seller_id <> auth.uid() then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status <> 'seller_pending' then raise exception 'ORDER_NOT_PENDING'; end if;
  if p_accept then
    perform 1 from public.marketplace_listings where id = v_order.listing_id and user_id = auth.uid() and status = 'active' for update;
    if not found then raise exception 'LISTING_NOT_AVAILABLE'; end if;
    if exists (select 1 from public.marketplace_orders o where o.listing_id = v_order.listing_id and o.id <> p_order_id
      and o.status in ('awaiting_fee_payment','payment_pending_review','contacts_released','in_progress')) then
      raise exception 'LISTING_ALREADY_RESERVED';
    end if;
    update public.marketplace_listings set status = 'reserved', updated_at = now() where id = v_order.listing_id and user_id = auth.uid();
  end if;
  update public.marketplace_orders set status = case when p_accept then 'awaiting_fee_payment' else 'cancelled' end, updated_at = now() where id = p_order_id;
  return case when p_accept then 'awaiting_fee_payment' else 'cancelled' end;
end; $$;

create or replace function public.cancel_marketplace_order(p_order_id uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_order public.marketplace_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found or auth.uid() not in (v_order.buyer_id, v_order.seller_id) then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status not in ('seller_pending','awaiting_fee_payment') then raise exception 'ORDER_CANNOT_BE_CANCELLED'; end if;
  update public.marketplace_orders set status = 'cancelled', updated_at = now() where id = p_order_id;
  update public.marketplace_listings set status = 'active', updated_at = now()
    where id = v_order.listing_id and user_id = v_order.seller_id and status = 'reserved';
  return 'cancelled';
end; $$;

revoke all on function public.cancel_marketplace_order(uuid) from public, anon;
grant execute on function public.cancel_marketplace_order(uuid) to authenticated;
