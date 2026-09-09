create table if not exists public.marketplace_listings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(title) between 2 and 160),
  description text not null default '' check (char_length(description) <= 4000),
  price numeric(12,2) not null check (price >= 0),
  currency text not null default 'USD' check (currency in ('USD','EUR','RUB')),
  photos text[] not null default '{}',
  status text not null default 'active' check (status in ('active','inactive','sold')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_listings_active_idx on public.marketplace_listings(status, created_at desc);
alter table public.marketplace_listings enable row level security;
drop policy if exists "marketplace read active" on public.marketplace_listings;
create policy "marketplace read active" on public.marketplace_listings for select to authenticated using (status = 'active' or user_id = auth.uid());
drop policy if exists "marketplace insert own" on public.marketplace_listings;
create policy "marketplace insert own" on public.marketplace_listings for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "marketplace update own" on public.marketplace_listings;
create policy "marketplace update own" on public.marketplace_listings for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "marketplace delete own" on public.marketplace_listings;
create policy "marketplace delete own" on public.marketplace_listings for delete to authenticated using (user_id = auth.uid());

create or replace function public.touch_marketplace_listing()
returns trigger language plpgsql security invoker set search_path = public
as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists marketplace_listings_updated_at on public.marketplace_listings;
create trigger marketplace_listings_updated_at before update on public.marketplace_listings for each row execute function public.touch_marketplace_listing();