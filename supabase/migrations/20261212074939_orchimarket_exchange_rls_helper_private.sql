
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;

create or replace function private.can_view_marketplace_exchange_listing(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public, private, pg_temp
as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.marketplace_exchange_proposals p
      join public.marketplace_listings l on l.id = p.listing_id
      where (p.listing_id = p_listing_id or p.offered_listing_id = p_listing_id)
        and (p.proposer_id = auth.uid() or l.user_id = auth.uid())
    )
    or exists (
      select 1 from public.marketplace_exchange_deals d
      where (d.listing_id = p_listing_id or d.offered_listing_id = p_listing_id)
        and (d.owner_id = auth.uid() or d.proposer_id = auth.uid())
    )
  );
$$;
revoke all on function private.can_view_marketplace_exchange_listing(uuid) from public, anon;
grant execute on function private.can_view_marketplace_exchange_listing(uuid) to authenticated;

drop policy if exists "marketplace read active" on public.marketplace_listings;
create policy "marketplace read active" on public.marketplace_listings
for select to authenticated
using (status = 'active' or user_id = (select auth.uid()) or private.can_view_marketplace_exchange_listing(id));

drop function if exists public.can_view_marketplace_exchange_listing(uuid);
