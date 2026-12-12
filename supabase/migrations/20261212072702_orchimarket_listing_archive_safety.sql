drop policy if exists "marketplace update own" on public.marketplace_listings;
create policy "marketplace update own active listings"
  on public.marketplace_listings for update to authenticated
  using (user_id = (select auth.uid()) and status = 'active')
  with check (user_id = (select auth.uid()) and status = 'active');

drop policy if exists "marketplace delete own" on public.marketplace_listings;
revoke delete on public.marketplace_listings from authenticated;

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
       where o.listing_id = l.id and o.status in ('awaiting_fee_payment','payment_pending_review','contacts_released','in_progress')
     );
  if not found then raise exception 'LISTING_CANNOT_BE_ARCHIVED'; end if;
end;
$$;
revoke all on function public.archive_marketplace_listing(uuid) from public, anon;
grant execute on function public.archive_marketplace_listing(uuid) to authenticated;
