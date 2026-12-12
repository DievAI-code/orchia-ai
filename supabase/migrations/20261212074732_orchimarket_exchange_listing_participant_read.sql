
drop policy if exists "marketplace read active" on public.marketplace_listings;
create policy "marketplace read active" on public.marketplace_listings
for select to authenticated
using (
  status = 'active'
  or user_id = (select auth.uid())
  or exists (
    select 1 from public.marketplace_exchange_proposals p
    where p.listing_id = marketplace_listings.id
      and (p.proposer_id = (select auth.uid()) or exists (
        select 1 from public.marketplace_listings owner_listing
        where owner_listing.id = p.listing_id and owner_listing.user_id = (select auth.uid())
      ))
  )
  or exists (
    select 1 from public.marketplace_exchange_deals d
    where (d.listing_id = marketplace_listings.id or d.offered_listing_id = marketplace_listings.id)
      and (d.owner_id = (select auth.uid()) or d.proposer_id = (select auth.uid()))
  )
);
