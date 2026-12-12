-- Unified Orchi Market barter lifecycle. Keep legacy exchange_* tables intact.
alter table public.marketplace_listings drop constraint if exists marketplace_listings_status_check;
alter table public.marketplace_listings add constraint marketplace_listings_status_check
  check (status in ('active','inactive','reserved','sold','removed'));

create table if not exists public.marketplace_exchange_proposals (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.marketplace_listings(id) on delete cascade,
  proposer_id uuid not null references auth.users(id) on delete cascade,
  offered_listing_id uuid references public.marketplace_listings(id) on delete set null,
  message text not null default '' check (char_length(message) <= 2000),
  status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists marketplace_exchange_proposals_listing_idx on public.marketplace_exchange_proposals(listing_id,created_at desc);
create index if not exists marketplace_exchange_proposals_proposer_idx on public.marketplace_exchange_proposals(proposer_id,created_at desc);

create table if not exists public.marketplace_exchange_deals (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null unique references public.marketplace_exchange_proposals(id),
  listing_id uuid not null references public.marketplace_listings(id),
  offered_listing_id uuid references public.marketplace_listings(id),
  owner_id uuid not null references auth.users(id), proposer_id uuid not null references auth.users(id),
  status text not null default 'agreed' check (status in ('agreed','preparing','dispatched','completed','cancelled','disputed')),
  proposer_received_at timestamptz, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists marketplace_exchange_deals_owner_idx on public.marketplace_exchange_deals(owner_id,created_at desc);
create index if not exists marketplace_exchange_deals_proposer_idx on public.marketplace_exchange_deals(proposer_id,created_at desc);
alter table public.marketplace_exchange_proposals enable row level security;
alter table public.marketplace_exchange_deals enable row level security;
drop policy if exists "Marketplace exchange proposal participants read" on public.marketplace_exchange_proposals;
create policy "Marketplace exchange proposal participants read" on public.marketplace_exchange_proposals for select to authenticated
using (proposer_id=(select auth.uid()) or exists(select 1 from public.marketplace_listings l where l.id=listing_id and l.user_id=(select auth.uid())));
drop policy if exists "Marketplace exchange deal participants read" on public.marketplace_exchange_deals;
create policy "Marketplace exchange deal participants read" on public.marketplace_exchange_deals for select to authenticated
using (owner_id=(select auth.uid()) or proposer_id=(select auth.uid()));
revoke all on public.marketplace_exchange_proposals from anon,authenticated;
revoke all on public.marketplace_exchange_deals from anon,authenticated;
grant select on public.marketplace_exchange_proposals to authenticated;
grant select on public.marketplace_exchange_deals to authenticated;

create or replace function public.create_marketplace_exchange_proposal(p_listing_id uuid,p_offered_listing_id uuid default null,p_message text default '')
returns uuid language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_user uuid:=auth.uid(); v_listing public.marketplace_listings%rowtype; v_offered public.marketplace_listings%rowtype; v_id uuid;
begin
 if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_listing from public.marketplace_listings where id=p_listing_id and status='active' for update;
 if not found or v_listing.listing_type not in ('exchange','sale_or_exchange') then raise exception 'LISTING_NOT_AVAILABLE_FOR_EXCHANGE'; end if;
 if v_listing.user_id=v_user then raise exception 'CANNOT_EXCHANGE_OWN_LISTING'; end if;
 if p_offered_listing_id is not null then
  select * into v_offered from public.marketplace_listings where id=p_offered_listing_id and user_id=v_user and status='active' for update;
  if not found or v_offered.listing_type not in ('exchange','sale_or_exchange') then raise exception 'OFFERED_LISTING_NOT_AVAILABLE'; end if;
 end if;
 if exists(select 1 from public.marketplace_exchange_proposals p where p.listing_id=p_listing_id and p.proposer_id=v_user and p.status='pending') then raise exception 'EXCHANGE_PROPOSAL_ALREADY_PENDING'; end if;
 insert into public.marketplace_exchange_proposals(listing_id,proposer_id,offered_listing_id,message)
 values(p_listing_id,v_user,p_offered_listing_id,coalesce(left(p_message,2000),'')) returning id into v_id;
 return v_id;
end; $$;

create or replace function public.accept_marketplace_exchange_proposal(p_proposal_id uuid)
returns uuid language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_proposal public.marketplace_exchange_proposals%rowtype; v_listing public.marketplace_listings%rowtype; v_offered public.marketplace_listings%rowtype; v_deal_id uuid;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_proposal from public.marketplace_exchange_proposals where id=p_proposal_id and status='pending' for update;
 if not found then raise exception 'PROPOSAL_NOT_AVAILABLE'; end if;
 select * into v_listing from public.marketplace_listings where id=v_proposal.listing_id and status='active' for update;
 if not found or v_listing.user_id<>auth.uid() or v_listing.listing_type not in ('exchange','sale_or_exchange') then raise exception 'NOT_LISTING_OWNER_OR_UNAVAILABLE'; end if;
 if exists(select 1 from public.marketplace_orders o where o.listing_id=v_listing.id and o.status in ('seller_pending','awaiting_fee_payment','payment_pending_review','contacts_released','in_progress')) then raise exception 'LISTING_HAS_ACTIVE_SALE_ORDER'; end if;
 if v_proposal.offered_listing_id is not null then
  select * into v_offered from public.marketplace_listings where id=v_proposal.offered_listing_id and user_id=v_proposal.proposer_id and status='active' for update;
  if not found then raise exception 'OFFERED_LISTING_NOT_AVAILABLE'; end if;
 end if;
 update public.marketplace_exchange_proposals set status='accepted',updated_at=now() where id=p_proposal_id;
 update public.marketplace_exchange_proposals set status='declined',updated_at=now() where listing_id=v_listing.id and id<>p_proposal_id and status='pending';
 update public.marketplace_listings set status='reserved',updated_at=now() where id=v_listing.id;
 if v_proposal.offered_listing_id is not null then update public.marketplace_listings set status='reserved',updated_at=now() where id=v_proposal.offered_listing_id; end if;
 insert into public.marketplace_exchange_deals(proposal_id,listing_id,offered_listing_id,owner_id,proposer_id)
 values(v_proposal.id,v_listing.id,v_proposal.offered_listing_id,v_listing.user_id,v_proposal.proposer_id) returning id into v_deal_id;
 return v_deal_id;
end; $$;

create or replace function public.decline_marketplace_exchange_proposal(p_proposal_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_listing_id uuid;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select listing_id into v_listing_id from public.marketplace_exchange_proposals where id=p_proposal_id and status='pending' for update;
 if not found then raise exception 'PROPOSAL_NOT_AVAILABLE'; end if;
 if not exists(select 1 from public.marketplace_listings where id=v_listing_id and user_id=auth.uid()) then raise exception 'NOT_LISTING_OWNER'; end if;
 update public.marketplace_exchange_proposals set status='declined',updated_at=now() where id=p_proposal_id;
end; $$;

create or replace function public.cancel_marketplace_exchange_proposal(p_proposal_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 update public.marketplace_exchange_proposals set status='cancelled',updated_at=now() where id=p_proposal_id and proposer_id=auth.uid() and status='pending';
 if not found then raise exception 'PROPOSAL_CANNOT_BE_CANCELLED'; end if;
end; $$;

create or replace function public.mark_marketplace_exchange_dispatched(p_deal_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 update public.marketplace_exchange_deals set status='dispatched',updated_at=now() where id=p_deal_id and owner_id=auth.uid() and status in ('agreed','preparing');
 if not found then raise exception 'DEAL_NOT_DISPATCHABLE'; end if;
end; $$;

create or replace function public.confirm_marketplace_exchange_received(p_deal_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_deal public.marketplace_exchange_deals%rowtype;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_deal from public.marketplace_exchange_deals where id=p_deal_id for update;
 if not found or v_deal.proposer_id<>auth.uid() then raise exception 'RECIPIENT_ONLY_OR_DEAL_NOT_FOUND'; end if;
 if v_deal.status<>'dispatched' then raise exception 'DEAL_NOT_DISPATCHED'; end if;
 update public.marketplace_exchange_deals set status='completed',proposer_received_at=coalesce(proposer_received_at,now()),updated_at=now() where id=p_deal_id;
 update public.marketplace_listings set status='sold',updated_at=now() where id=v_deal.listing_id;
 if v_deal.offered_listing_id is not null then update public.marketplace_listings set status='sold',updated_at=now() where id=v_deal.offered_listing_id; end if;
end; $$;

create or replace function public.cancel_marketplace_exchange_deal(p_deal_id uuid)
returns void language plpgsql security definer set search_path=pg_catalog,public,pg_temp as $$
declare v_deal public.marketplace_exchange_deals%rowtype;
begin
 if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
 select * into v_deal from public.marketplace_exchange_deals where id=p_deal_id for update;
 if not found or auth.uid() not in (v_deal.owner_id,v_deal.proposer_id) then raise exception 'DEAL_NOT_FOUND'; end if;
 if v_deal.status not in ('agreed','preparing') then raise exception 'DEAL_CANNOT_BE_CANCELLED'; end if;
 update public.marketplace_exchange_deals set status='cancelled',updated_at=now() where id=p_deal_id;
 update public.marketplace_listings set status='active',updated_at=now() where id=v_deal.listing_id and status='reserved';
 if v_deal.offered_listing_id is not null then update public.marketplace_listings set status='active',updated_at=now() where id=v_deal.offered_listing_id and status='reserved'; end if;
end; $$;

revoke all on function public.create_marketplace_exchange_proposal(uuid,uuid,text) from public,anon;
revoke all on function public.accept_marketplace_exchange_proposal(uuid) from public,anon;
revoke all on function public.decline_marketplace_exchange_proposal(uuid) from public,anon;
revoke all on function public.cancel_marketplace_exchange_proposal(uuid) from public,anon;
revoke all on function public.mark_marketplace_exchange_dispatched(uuid) from public,anon;
revoke all on function public.confirm_marketplace_exchange_received(uuid) from public,anon;
revoke all on function public.cancel_marketplace_exchange_deal(uuid) from public,anon;
grant execute on function public.create_marketplace_exchange_proposal(uuid,uuid,text) to authenticated;
grant execute on function public.accept_marketplace_exchange_proposal(uuid) to authenticated;
grant execute on function public.decline_marketplace_exchange_proposal(uuid) to authenticated;
grant execute on function public.cancel_marketplace_exchange_proposal(uuid) to authenticated;
grant execute on function public.mark_marketplace_exchange_dispatched(uuid) to authenticated;
grant execute on function public.confirm_marketplace_exchange_received(uuid) to authenticated;
grant execute on function public.cancel_marketplace_exchange_deal(uuid) to authenticated;
