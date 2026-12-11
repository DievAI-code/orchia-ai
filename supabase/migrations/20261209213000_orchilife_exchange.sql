-- OrchiLife Exchange: listings, proposals, safe deal lifecycle and reputation.
create table if not exists public.exchange_listings (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade,
 linked_plant_id uuid references public.plants(id) on delete set null,
 title text not null check (char_length(title) between 2 and 120),
 botanical_name text,
 listing_type text not null check (listing_type in ('adult','keiki','division','surplus')),
 description text not null default '',
 country text not null,
 region text,
 desired_exchange text not null default '',
 image_url text,
 mother_plant_image_url text,
 origin_note text,
 health_notes text,
 health_declaration jsonb not null default '{}'::jsonb,
 status text not null default 'active' check (status in ('active','reserved','completed','withdrawn')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists exchange_listings_active_created_idx on public.exchange_listings(status, created_at desc);
create index if not exists exchange_listings_owner_idx on public.exchange_listings(owner_id);

create table if not exists public.exchange_proposals (
 id uuid primary key default gen_random_uuid(),
 listing_id uuid not null references public.exchange_listings(id) on delete cascade,
 proposer_id uuid not null references auth.users(id) on delete cascade,
 offered_listing_id uuid references public.exchange_listings(id) on delete set null,
 destination_country text not null,
 message text not null default '',
 status text not null default 'pending' check (status in ('pending','accepted','declined','cancelled')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists exchange_proposals_listing_idx on public.exchange_proposals(listing_id, created_at desc);
create index if not exists exchange_proposals_proposer_idx on public.exchange_proposals(proposer_id, created_at desc);

create table if not exists public.exchange_deals (
 id uuid primary key default gen_random_uuid(),
 proposal_id uuid not null unique references public.exchange_proposals(id),
 listing_id uuid not null references public.exchange_listings(id),
 owner_id uuid not null references auth.users(id),
 proposer_id uuid not null references auth.users(id),
 status text not null default 'agreed' check (status in ('agreed','preparing','dispatched','received','completed','disputed','cancelled')),
 origin_country text not null,
 destination_country text not null,
 trade_review_status text not null default 'needs_review' check (trade_review_status in ('needs_review','documents_required','cleared_by_parties','blocked')),
 trade_review_note text,
 owner_received_at timestamptz,
 proposer_received_at timestamptz,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create index if not exists exchange_deals_owner_idx on public.exchange_deals(owner_id, created_at desc);
create index if not exists exchange_deals_proposer_idx on public.exchange_deals(proposer_id, created_at desc);

create table if not exists public.exchange_reviews (
 id uuid primary key default gen_random_uuid(),
 deal_id uuid not null references public.exchange_deals(id) on delete cascade,
 reviewer_id uuid not null references auth.users(id) on delete cascade,
 recipient_id uuid not null references auth.users(id) on delete cascade,
 rating smallint not null check (rating between 1 and 5),
 comment text not null default '',
 created_at timestamptz not null default now(),
 unique (deal_id, reviewer_id),
 check (reviewer_id <> recipient_id)
);
create table if not exists public.exchange_reports (
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid not null references auth.users(id) on delete cascade,
 listing_id uuid references public.exchange_listings(id) on delete set null,
 deal_id uuid references public.exchange_deals(id) on delete set null,
 reason text not null,
 details text not null default '',
 status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
 created_at timestamptz not null default now()
);

alter table public.exchange_listings enable row level security;
alter table public.exchange_proposals enable row level security;
alter table public.exchange_deals enable row level security;
alter table public.exchange_reviews enable row level security;
alter table public.exchange_reports enable row level security;

drop policy if exists "Exchange listings are visible to owners and active community" on public.exchange_listings;
create policy "Exchange listings are visible to owners and active community" on public.exchange_listings for select to authenticated using (status = 'active' or owner_id = auth.uid());
drop policy if exists "Users create their own exchange listings" on public.exchange_listings;
create policy "Users create their own exchange listings" on public.exchange_listings for insert to authenticated with check (owner_id = auth.uid());
-- Listing state changes are server-controlled; the client currently needs only read/create access.
drop policy if exists "Owners update their exchange listings" on public.exchange_listings;
drop policy if exists "Owners delete their exchange listings" on public.exchange_listings;
revoke update, delete on public.exchange_listings from public, anon, authenticated;

drop policy if exists "Participants read exchange proposals" on public.exchange_proposals;
create policy "Participants read exchange proposals" on public.exchange_proposals for select to authenticated using (proposer_id = auth.uid() or exists (select 1 from public.exchange_listings l where l.id = listing_id and l.owner_id = auth.uid()));
drop policy if exists "Users create exchange proposals" on public.exchange_proposals;
create policy "Users create exchange proposals" on public.exchange_proposals for insert to authenticated with check (
 proposer_id = auth.uid()
 and exists (
  select 1 from public.exchange_listings l
  where l.id = listing_id and l.status = 'active' and l.owner_id <> auth.uid()
 )
 and (
  offered_listing_id is null
  or exists (
   select 1 from public.exchange_listings offered
   where offered.id = offered_listing_id
    and offered.owner_id = auth.uid()
    and offered.status = 'active'
  )
 )
);
-- Proposal status changes are performed only by narrowly scoped RPCs.
drop policy if exists "Proposal participants update proposals" on public.exchange_proposals;

drop policy if exists "Deal participants read deals" on public.exchange_deals;
create policy "Deal participants read deals" on public.exchange_deals for select to authenticated using (owner_id = auth.uid() or proposer_id = auth.uid());
-- Deal state is changed only through security-definer lifecycle RPCs.

drop policy if exists "Exchange reviews are public to authenticated users" on public.exchange_reviews;
create policy "Exchange reviews are public to authenticated users" on public.exchange_reviews for select to authenticated using (true);
drop policy if exists "Completed deal participants can review each other" on public.exchange_reviews;
create policy "Completed deal participants can review each other" on public.exchange_reviews for insert to authenticated with check (
 reviewer_id = auth.uid() and exists (
  select 1 from public.exchange_deals d where d.id = deal_id and d.status = 'completed'
  and (d.owner_id = auth.uid() or d.proposer_id = auth.uid())
  and recipient_id = case when d.owner_id = auth.uid() then d.proposer_id else d.owner_id end
 )
);
drop policy if exists "Users submit exchange reports" on public.exchange_reports;
create policy "Users submit exchange reports" on public.exchange_reports for insert to authenticated with check (reporter_id = auth.uid());
drop policy if exists "Reporters read their own reports" on public.exchange_reports;
create policy "Reporters read their own reports" on public.exchange_reports for select to authenticated using (reporter_id = auth.uid());

create or replace function public.accept_exchange_proposal(p_proposal_id uuid) returns uuid
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_proposal public.exchange_proposals%rowtype; v_listing public.exchange_listings%rowtype; v_deal_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select * into v_proposal from public.exchange_proposals where id = p_proposal_id and status = 'pending' for update;
 if not found then raise exception 'proposal_not_available'; end if;
 select * into v_listing from public.exchange_listings where id = v_proposal.listing_id and status = 'active' for update;
 if not found or v_listing.owner_id <> auth.uid() then raise exception 'not_listing_owner_or_unavailable'; end if;
 update public.exchange_proposals set status = 'accepted', updated_at = now() where id = p_proposal_id;
 update public.exchange_proposals set status = 'declined', updated_at = now() where listing_id = v_listing.id and id <> p_proposal_id and status = 'pending';
 update public.exchange_listings set status = 'reserved', updated_at = now() where id = v_listing.id;
 insert into public.exchange_deals(proposal_id, listing_id, owner_id, proposer_id, origin_country, destination_country)
 values(v_proposal.id, v_listing.id, v_listing.owner_id, v_proposal.proposer_id, v_listing.country, v_proposal.destination_country)
 returning id into v_deal_id;
 return v_deal_id;
end; $$;
revoke all on function public.accept_exchange_proposal(uuid) from public;
grant execute on function public.accept_exchange_proposal(uuid) to authenticated;

create or replace function public.confirm_exchange_deal_received(p_deal_id uuid) returns text
language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare v_deal public.exchange_deals%rowtype;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select * into v_deal from public.exchange_deals where id = p_deal_id for update;
 if not found or auth.uid() <> v_deal.proposer_id then
  raise exception 'recipient_only_or_deal_not_found';
 end if;
 if v_deal.status not in ('dispatched','received') then raise exception 'deal_not_dispatched'; end if;
 -- This Exchange flow currently represents one plant sent by the listing owner
 -- to the proposer. Completion therefore requires receipt confirmation only
 -- from the destination participant, not an impossible second receipt.
 update public.exchange_deals
 set proposer_received_at = coalesce(proposer_received_at, now()),
     status = 'completed',
     updated_at = now()
 where id = p_deal_id;
 update public.exchange_listings set status = 'completed', updated_at = now() where id = v_deal.listing_id;
 return 'completed';
end; $$;
revoke all on function public.confirm_exchange_deal_received(uuid) from public;
grant execute on function public.confirm_exchange_deal_received(uuid) to authenticated;

grant select, insert on public.exchange_listings to authenticated;
grant select, insert on public.exchange_proposals to authenticated;
grant select on public.exchange_deals to authenticated;
grant select, insert on public.exchange_reviews to authenticated;
grant select, insert on public.exchange_reports to authenticated;

create or replace function public.decline_exchange_proposal(p_proposal_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_listing_id uuid;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select listing_id into v_listing_id
 from public.exchange_proposals
 where id = p_proposal_id and status = 'pending'
 for update;
 if not found then raise exception 'proposal_not_available'; end if;
 if not exists (
  select 1 from public.exchange_listings
  where id = v_listing_id and owner_id = auth.uid()
 ) then raise exception 'not_listing_owner'; end if;
 update public.exchange_proposals
 set status = 'declined', updated_at = now()
 where id = p_proposal_id;
end;
$$;
revoke all on function public.decline_exchange_proposal(uuid) from public;
grant execute on function public.decline_exchange_proposal(uuid) to authenticated;

create or replace function public.mark_exchange_deal_dispatched(p_deal_id uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_deal public.exchange_deals%rowtype;
begin
 if auth.uid() is null then raise exception 'authentication_required'; end if;
 select * into v_deal from public.exchange_deals where id = p_deal_id for update;
 if not found or auth.uid() <> v_deal.owner_id then
  raise exception 'listing_owner_only_or_deal_not_found';
 end if;
 if v_deal.status not in ('agreed','preparing','dispatched') then
  raise exception 'deal_not_dispatchable';
 end if;
 update public.exchange_deals set status = 'dispatched', updated_at = now() where id = p_deal_id;
end;
$$;
revoke all on function public.mark_exchange_deal_dispatched(uuid) from public;
grant execute on function public.mark_exchange_deal_dispatched(uuid) to authenticated;
