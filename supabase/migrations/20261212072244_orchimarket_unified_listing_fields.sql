alter table public.marketplace_listings
  add column if not exists desired_exchange text not null default '';
alter table public.marketplace_listings alter column currency set default 'RUB';
alter table public.marketplace_listings
  drop constraint if exists marketplace_listings_sale_currency_rub_check;
alter table public.marketplace_listings
  add constraint marketplace_listings_sale_currency_rub_check
  check (listing_type = 'exchange' or currency = 'RUB');
