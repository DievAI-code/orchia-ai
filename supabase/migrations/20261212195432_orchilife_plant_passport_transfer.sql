alter table public.marketplace_listings
  add column if not exists linked_plant_id uuid null
  references public.plants(id) on delete set null;

create index if not exists marketplace_listings_linked_plant_idx
  on public.marketplace_listings(linked_plant_id)
  where linked_plant_id is not null;

create unique index if not exists marketplace_one_active_listing_per_plant_idx
  on public.marketplace_listings(linked_plant_id)
  where linked_plant_id is not null and status in ('active', 'reserved');

alter table public.plant_events
  add column if not exists share_with_next_owner boolean not null default false;

create table if not exists public.plant_ownership_transfers (
  id uuid primary key default gen_random_uuid(),
  plant_id uuid not null references public.plants(id) on delete cascade,
  from_user_id uuid not null references auth.users(id),
  to_user_id uuid not null references auth.users(id),
  transfer_type text not null check (transfer_type in ('sale', 'exchange')),
  marketplace_order_id uuid null references public.marketplace_orders(id) on delete set null,
  exchange_deal_id uuid null references public.marketplace_exchange_deals(id) on delete set null,
  transferred_at timestamptz not null default now(),
  constraint plant_ownership_transfer_parties_differ check (from_user_id <> to_user_id),
  constraint plant_ownership_transfer_reference_check check (
    (transfer_type = 'sale' and marketplace_order_id is not null and exchange_deal_id is null)
    or
    (transfer_type = 'exchange' and marketplace_order_id is null and exchange_deal_id is not null)
  ),
  unique (plant_id, marketplace_order_id),
  unique (plant_id, exchange_deal_id)
);

alter table public.plant_ownership_transfers enable row level security;
revoke all on public.plant_ownership_transfers from anon, authenticated;
grant select on public.plant_ownership_transfers to authenticated;
drop policy if exists plant_ownership_transfers_participants_read on public.plant_ownership_transfers;
create policy plant_ownership_transfers_participants_read
  on public.plant_ownership_transfers
  for select to authenticated
  using ((select auth.uid()) in (from_user_id, to_user_id));

create or replace function private.validate_marketplace_listing_plant_link()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare
  v_owner_id uuid;
begin
  if tg_op = 'UPDATE'
     and new.linked_plant_id is not distinct from old.linked_plant_id
     and new.user_id = old.user_id then
    return new;
  end if;

  if new.linked_plant_id is null then
    return new;
  end if;

  select p.user_id into v_owner_id
  from public.plants p
  where p.id = new.linked_plant_id;

  if not found or v_owner_id <> new.user_id then
    raise exception 'LINKED_PLANT_NOT_OWNED';
  end if;

  return new;
end;
$$;

revoke all on function private.validate_marketplace_listing_plant_link() from public, anon, authenticated;

drop trigger if exists validate_marketplace_listing_plant_link on public.marketplace_listings;
create trigger validate_marketplace_listing_plant_link
  before insert or update of linked_plant_id, user_id
  on public.marketplace_listings
  for each row execute function private.validate_marketplace_listing_plant_link();

create or replace function private.transfer_orchid_plant(
  p_plant_id uuid,
  p_from_user_id uuid,
  p_to_user_id uuid,
  p_transfer_type text,
  p_marketplace_order_id uuid default null,
  p_exchange_deal_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare
  v_plant public.plants%rowtype;
  v_passport public.plant_events%rowtype;
  v_has_passport boolean := false;
begin
  if p_plant_id is null then return; end if;
  if p_from_user_id is null or p_to_user_id is null or p_from_user_id = p_to_user_id then
    raise exception 'INVALID_PLANT_TRANSFER_PARTIES';
  end if;
  if p_transfer_type not in ('sale', 'exchange') then
    raise exception 'INVALID_PLANT_TRANSFER_TYPE';
  end if;

  select * into v_plant
  from public.plants
  where id = p_plant_id
  for update;

  if not found or v_plant.user_id <> p_from_user_id then
    raise exception 'PLANT_OWNERSHIP_CHANGED';
  end if;

  select * into v_passport
  from public.plant_events
  where plant_id = p_plant_id
    and user_id = p_from_user_id
    and event_type = 'passport_details'
  order by event_date desc, created_at desc
  limit 1;
  v_has_passport := found;

  update public.plants
  set user_id = p_to_user_id, updated_at = now()
  where id = p_plant_id and user_id = p_from_user_id;

  if not found then
    raise exception 'PLANT_OWNERSHIP_CHANGED';
  end if;

  if v_has_passport then
    insert into public.plant_events
      (plant_id, user_id, event_type, title, description, event_date, metadata, share_with_next_owner)
    values
      (p_plant_id, p_to_user_id, 'passport_details', v_passport.title,
       v_passport.description, v_passport.event_date,
       coalesce(v_passport.metadata, '{}'::jsonb) || jsonb_build_object('transferred_from', p_from_user_id),
       false);
  end if;

  insert into public.plant_events
    (plant_id, user_id, event_type, title, description, event_date, metadata, share_with_next_owner)
  select
    e.plant_id, p_to_user_id, e.event_type, e.title, e.description, e.event_date,
    coalesce(e.metadata, '{}'::jsonb) || jsonb_build_object('transferred_from', p_from_user_id),
    false
  from public.plant_events e
  where e.plant_id = p_plant_id
    and e.user_id = p_from_user_id
    and e.share_with_next_owner = true
    and e.event_type not in ('passport_details', 'ownership_transfer');

  insert into public.plant_ownership_transfers
    (plant_id, from_user_id, to_user_id, transfer_type, marketplace_order_id, exchange_deal_id)
  values
    (p_plant_id, p_from_user_id, p_to_user_id, p_transfer_type, p_marketplace_order_id, p_exchange_deal_id);

  insert into public.plant_events
    (plant_id, user_id, event_type, title, description, event_date, metadata, share_with_next_owner)
  values
    (p_plant_id, p_to_user_id, 'ownership_transfer',
     'Plant ownership transferred',
     'The plant passport and selected history were transferred to the new owner.',
     now(),
     jsonb_build_object(
       'from_user_id', p_from_user_id,
       'to_user_id', p_to_user_id,
       'transfer_type', p_transfer_type,
       'marketplace_order_id', p_marketplace_order_id,
       'exchange_deal_id', p_exchange_deal_id
     ),
     false);
end;
$$;

revoke all on function private.transfer_orchid_plant(uuid, uuid, uuid, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.confirm_marketplace_order_completion(p_order_id uuid)
returns text
language plpgsql
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare
  v_order public.marketplace_orders%rowtype;
  v_listing public.marketplace_listings%rowtype;
  v_status text;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_order
  from public.marketplace_orders
  where id = p_order_id
  for update;

  if not found or auth.uid() not in (v_order.buyer_id, v_order.seller_id) then
    raise exception 'ORDER_NOT_FOUND';
  end if;
  if v_order.status not in ('contacts_released', 'in_progress') then
    raise exception 'ORDER_NOT_READY_TO_COMPLETE';
  end if;

  update public.marketplace_orders
  set buyer_completed_at = case
        when auth.uid() = buyer_id then coalesce(buyer_completed_at, now())
        else buyer_completed_at
      end,
      seller_completed_at = case
        when auth.uid() = seller_id then coalesce(seller_completed_at, now())
        else seller_completed_at
      end,
      status = case
        when (auth.uid() = buyer_id or buyer_completed_at is not null)
         and (auth.uid() = seller_id or seller_completed_at is not null) then 'completed'
        else 'in_progress'
      end,
      updated_at = now()
  where id = p_order_id
  returning status into v_status;

  if v_status = 'completed' then
    select * into v_listing
    from public.marketplace_listings
    where id = v_order.listing_id
    for update;

    if not found or v_listing.user_id <> v_order.seller_id then
      raise exception 'LISTING_OWNER_CHANGED';
    end if;

    if v_listing.linked_plant_id is not null then
      perform private.transfer_orchid_plant(
        v_listing.linked_plant_id,
        v_order.seller_id,
        v_order.buyer_id,
        'sale',
        p_order_id,
        null
      );
    end if;

    update public.marketplace_listings
    set status = 'sold', updated_at = now()
    where id = v_order.listing_id and user_id = v_order.seller_id;

    return 'completed';
  end if;

  return 'in_progress';
end;
$$;

revoke all on function public.confirm_marketplace_order_completion(uuid) from public, anon;
grant execute on function public.confirm_marketplace_order_completion(uuid) to authenticated;

create or replace function public.confirm_marketplace_exchange_received(p_deal_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
declare
  v_deal public.marketplace_exchange_deals%rowtype;
  v_listing public.marketplace_listings%rowtype;
  v_offered public.marketplace_listings%rowtype;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_deal
  from public.marketplace_exchange_deals
  where id = p_deal_id
  for update;

  if not found or v_deal.proposer_id <> auth.uid() then
    raise exception 'RECIPIENT_ONLY_OR_DEAL_NOT_FOUND';
  end if;
  if v_deal.status <> 'dispatched' then
    raise exception 'DEAL_NOT_DISPATCHED';
  end if;

  select * into v_listing
  from public.marketplace_listings
  where id = v_deal.listing_id
  for update;

  if not found or v_listing.user_id <> v_deal.owner_id then
    raise exception 'EXCHANGE_LISTING_OWNER_CHANGED';
  end if;

  if v_listing.linked_plant_id is not null then
    perform private.transfer_orchid_plant(
      v_listing.linked_plant_id,
      v_deal.owner_id,
      v_deal.proposer_id,
      'exchange',
      null,
      p_deal_id
    );
  end if;

  if v_deal.offered_listing_id is not null then
    select * into v_offered
    from public.marketplace_listings
    where id = v_deal.offered_listing_id
    for update;

    if not found or v_offered.user_id <> v_deal.proposer_id then
      raise exception 'OFFERED_LISTING_OWNER_CHANGED';
    end if;

    if v_offered.linked_plant_id is not null then
      perform private.transfer_orchid_plant(
        v_offered.linked_plant_id,
        v_deal.proposer_id,
        v_deal.owner_id,
        'exchange',
        null,
        p_deal_id
      );
    end if;
  end if;

  update public.marketplace_exchange_deals
  set status = 'completed',
      proposer_received_at = coalesce(proposer_received_at, now()),
      updated_at = now()
  where id = p_deal_id;

  update public.marketplace_listings
  set status = 'sold', updated_at = now()
  where id = v_deal.listing_id;

  if v_deal.offered_listing_id is not null then
    update public.marketplace_listings
    set status = 'sold', updated_at = now()
    where id = v_deal.offered_listing_id;
  end if;
end;
$$;

revoke all on function public.confirm_marketplace_exchange_received(uuid) from public, anon;
grant execute on function public.confirm_marketplace_exchange_received(uuid) to authenticated;
