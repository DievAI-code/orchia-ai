-- Orchi Market: seller-paid flat commission, manual SBP confirmation.
alter table public.marketplace_listings
  add column if not exists listing_type text not null default 'sale';

alter table public.marketplace_listings
  drop constraint if exists marketplace_listings_listing_type_check;
alter table public.marketplace_listings
  add constraint marketplace_listings_listing_type_check
  check (listing_type in ('sale', 'exchange', 'sale_or_exchange'));

create table if not exists public.marketplace_settings (
  id boolean primary key default true check (id = true),
  commission_kopecks integer not null default 9900 check (commission_kopecks >= 0),
  sbp_phone text not null default '',
  recipient_name text not null default '',
  bank_name text not null default '',
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);
insert into public.marketplace_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.marketplace_orders (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete restrict,
  buyer_id uuid not null references auth.users(id) on delete restrict,
  seller_id uuid not null references auth.users(id) on delete restrict,
  price_snapshot numeric(12,2) not null check (price_snapshot >= 0),
  currency_snapshot text not null default 'RUB',
  commission_kopecks integer not null check (commission_kopecks >= 0),
  payment_code text not null unique default ('OM-' || upper(substr(encode(gen_random_bytes(5), 'hex'), 1, 8))),
  status text not null default 'seller_pending'
    check (status in ('seller_pending','awaiting_fee_payment','payment_pending_review','contacts_released','in_progress','completed','cancelled')),
  payment_submitted_at timestamptz,
  paid_at timestamptz,
  admin_confirmed_by uuid references auth.users(id),
  buyer_completed_at timestamptz,
  seller_completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint marketplace_orders_not_self check (buyer_id <> seller_id)
);

create index if not exists marketplace_orders_buyer_created_idx on public.marketplace_orders (buyer_id, created_at desc);
create index if not exists marketplace_orders_seller_created_idx on public.marketplace_orders (seller_id, created_at desc);
create index if not exists marketplace_orders_status_created_idx on public.marketplace_orders (status, created_at desc);

alter table public.marketplace_settings enable row level security;
alter table public.marketplace_orders enable row level security;

drop policy if exists "Founder manages marketplace settings" on public.marketplace_settings;
create policy "Founder manages marketplace settings"
  on public.marketplace_settings for all to authenticated
  using ((select public.is_founder()))
  with check ((select public.is_founder()));

drop policy if exists "Order participants and founder read marketplace orders" on public.marketplace_orders;
create policy "Order participants and founder read marketplace orders"
  on public.marketplace_orders for select to authenticated
  using (buyer_id = (select auth.uid()) or seller_id = (select auth.uid()) or (select public.is_founder()));

grant select on public.marketplace_orders to authenticated;
grant select on public.marketplace_settings to authenticated;

create or replace function public.create_marketplace_order(p_listing_id uuid)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare v_user uuid := auth.uid(); v_listing public.marketplace_listings%rowtype; v_fee integer; v_order_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_listing from public.marketplace_listings where id = p_listing_id and status = 'active' for update;
  if not found then raise exception 'LISTING_NOT_AVAILABLE'; end if;
  if v_listing.user_id = v_user then raise exception 'CANNOT_BUY_OWN_LISTING'; end if;
  if v_listing.listing_type not in ('sale','sale_or_exchange') then raise exception 'LISTING_NOT_FOR_SALE'; end if;
  if v_listing.currency <> 'RUB' then raise exception 'SALE_CURRENCY_MUST_BE_RUB'; end if;
  select commission_kopecks into v_fee from public.marketplace_settings where id = true and enabled = true;
  if v_fee is null then raise exception 'MARKETPLACE_PAYMENTS_NOT_CONFIGURED'; end if;
  insert into public.marketplace_orders (listing_id,buyer_id,seller_id,price_snapshot,currency_snapshot,commission_kopecks)
  values (v_listing.id,v_user,v_listing.user_id,v_listing.price,'RUB',v_fee) returning id into v_order_id;
  return v_order_id;
end; $$;

create or replace function public.respond_marketplace_order(p_order_id uuid, p_accept boolean)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_order public.marketplace_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found or v_order.seller_id <> auth.uid() then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status <> 'seller_pending' then raise exception 'ORDER_NOT_PENDING'; end if;
  update public.marketplace_orders set status = case when p_accept then 'awaiting_fee_payment' else 'cancelled' end, updated_at = now() where id = p_order_id;
  return case when p_accept then 'awaiting_fee_payment' else 'cancelled' end;
end; $$;

create or replace function public.get_marketplace_payment_info(p_order_id uuid)
returns table (payment_code text, commission_kopecks integer, sbp_phone text, recipient_name text, bank_name text)
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return query select o.payment_code, o.commission_kopecks, s.sbp_phone, s.recipient_name, s.bank_name
  from public.marketplace_orders o cross join public.marketplace_settings s
  where o.id = p_order_id and o.seller_id = auth.uid() and o.status = 'awaiting_fee_payment'
    and s.id = true and s.enabled = true and s.sbp_phone <> '';
  if not found then raise exception 'PAYMENT_INFO_UNAVAILABLE'; end if;
end; $$;

create or replace function public.submit_marketplace_fee_payment(p_order_id uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  update public.marketplace_orders set status = 'payment_pending_review', payment_submitted_at = now(), updated_at = now()
  where id = p_order_id and seller_id = auth.uid() and status = 'awaiting_fee_payment';
  if not found then raise exception 'ORDER_NOT_READY_FOR_PAYMENT'; end if;
  return 'payment_pending_review';
end; $$;

create or replace function public.admin_confirm_marketplace_fee(p_order_id uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not coalesce(public.is_founder(), false) then raise exception 'FOUNDER_REQUIRED'; end if;
  update public.marketplace_orders set status = 'contacts_released', paid_at = now(), admin_confirmed_by = auth.uid(), updated_at = now()
  where id = p_order_id and status = 'payment_pending_review' and paid_at is null;
  if not found then raise exception 'PAYMENT_NOT_PENDING_OR_ALREADY_CONFIRMED'; end if;
  insert into public.payment_audit_log (actor_id, action, details)
  values (auth.uid(), 'marketplace_commission_confirmed', jsonb_build_object('order_id', p_order_id));
  return 'contacts_released';
end; $$;

create or replace function public.admin_reject_marketplace_fee(p_order_id uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not coalesce(public.is_founder(), false) then raise exception 'FOUNDER_REQUIRED'; end if;
  update public.marketplace_orders set status = 'awaiting_fee_payment', payment_submitted_at = null, updated_at = now()
  where id = p_order_id and status = 'payment_pending_review' and paid_at is null;
  if not found then raise exception 'PAYMENT_NOT_PENDING'; end if;
  insert into public.payment_audit_log (actor_id, action, details)
  values (auth.uid(), 'marketplace_commission_rejected', jsonb_build_object('order_id', p_order_id));
  return 'awaiting_fee_payment';
end; $$;

create or replace function public.confirm_marketplace_order_completion(p_order_id uuid)
returns text language plpgsql security definer set search_path = public, pg_temp as $$
declare v_order public.marketplace_orders%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_order from public.marketplace_orders where id = p_order_id for update;
  if not found or auth.uid() not in (v_order.buyer_id, v_order.seller_id) then raise exception 'ORDER_NOT_FOUND'; end if;
  if v_order.status not in ('contacts_released','in_progress') then raise exception 'ORDER_NOT_READY_TO_COMPLETE'; end if;
  update public.marketplace_orders
  set buyer_completed_at = case when auth.uid() = buyer_id then coalesce(buyer_completed_at, now()) else buyer_completed_at end,
      seller_completed_at = case when auth.uid() = seller_id then coalesce(seller_completed_at, now()) else seller_completed_at end,
      status = case when (auth.uid() = buyer_id or buyer_completed_at is not null)
        and (auth.uid() = seller_id or seller_completed_at is not null) then 'completed' else 'in_progress' end,
      updated_at = now()
  where id = p_order_id;
  if (select status from public.marketplace_orders where id = p_order_id) = 'completed' then
    update public.marketplace_listings set status = 'sold', updated_at = now() where id = v_order.listing_id and user_id = v_order.seller_id;
    return 'completed';
  end if;
  return 'in_progress';
end; $$;

create or replace function public.admin_update_marketplace_settings(p_commission_kopecks integer,p_sbp_phone text,p_recipient_name text,p_bank_name text,p_enabled boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not coalesce(public.is_founder(), false) then raise exception 'FOUNDER_REQUIRED'; end if;
  if p_commission_kopecks < 0 or p_commission_kopecks > 10000000 then raise exception 'INVALID_COMMISSION'; end if;
  update public.marketplace_settings set commission_kopecks = p_commission_kopecks, sbp_phone = coalesce(p_sbp_phone, ''),
    recipient_name = coalesce(p_recipient_name, ''), bank_name = coalesce(p_bank_name, ''), enabled = coalesce(p_enabled, false),
    updated_at = now(), updated_by = auth.uid() where id = true;
  if not found then raise exception 'MARKETPLACE_SETTINGS_MISSING'; end if;
end; $$;

revoke all on function public.create_marketplace_order(uuid) from public, anon;
revoke all on function public.respond_marketplace_order(uuid, boolean) from public, anon;
revoke all on function public.get_marketplace_payment_info(uuid) from public, anon;
revoke all on function public.submit_marketplace_fee_payment(uuid) from public, anon;
revoke all on function public.admin_confirm_marketplace_fee(uuid) from public, anon;
revoke all on function public.admin_reject_marketplace_fee(uuid) from public, anon;
revoke all on function public.confirm_marketplace_order_completion(uuid) from public, anon;
revoke all on function public.admin_update_marketplace_settings(integer,text,text,text,boolean) from public, anon;
grant execute on function public.create_marketplace_order(uuid) to authenticated;
grant execute on function public.respond_marketplace_order(uuid, boolean) to authenticated;
grant execute on function public.get_marketplace_payment_info(uuid) to authenticated;
grant execute on function public.submit_marketplace_fee_payment(uuid) to authenticated;
grant execute on function public.admin_confirm_marketplace_fee(uuid) to authenticated;
grant execute on function public.admin_reject_marketplace_fee(uuid) to authenticated;
grant execute on function public.confirm_marketplace_order_completion(uuid) to authenticated;
grant execute on function public.admin_update_marketplace_settings(integer,text,text,text,boolean) to authenticated;
