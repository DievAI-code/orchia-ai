-- Public OrchiLife support settings, manual SBP requests, and admin access code.
create extension if not exists pgcrypto;

create table if not exists public.payment_settings (
  id uuid primary key default gen_random_uuid(),
  sbp_phone text not null default '',
  recipient_name text not null default '',
  bank_name text not null default '',
  qr_image_url text,
  instructions_ru text not null default '',
  instructions_en text not null default '',
  currency text not null default 'RUB' check (currency = 'RUB'),
  enabled boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  amount_kopecks bigint not null check (amount_kopecks > 0),
  currency text not null default 'RUB' check (currency = 'RUB'),
  type text not null default 'donation',
  payment_code text not null unique,
  status text not null default 'pending' check (status in ('pending','confirmed','rejected','cancelled')),
  sbp_phone_snapshot text not null,
  recipient_name_snapshot text not null,
  bank_name_snapshot text not null,
  rejection_reason text,
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  confirmed_by uuid references auth.users(id)
);

create table if not exists public.payment_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references auth.users(id),
  request_id uuid references public.payment_requests(id),
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_access_settings (
  id boolean primary key default true check (id),
  code_hash text not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

insert into public.admin_access_settings (id, code_hash)
values (true, encode(extensions.digest('31975', 'sha256'), 'hex'))
on conflict (id) do nothing;

alter table public.payment_settings enable row level security;
alter table public.payment_requests enable row level security;
alter table public.payment_audit_log enable row level security;
alter table public.admin_access_settings enable row level security;

drop policy if exists payment_settings_public_read on public.payment_settings;
create policy payment_settings_public_read on public.payment_settings for select using (enabled = true);
drop policy if exists payment_requests_owner_read on public.payment_requests;
create policy payment_requests_owner_read on public.payment_requests for select to authenticated using (user_id = auth.uid());
drop policy if exists payment_requests_owner_insert on public.payment_requests;
create policy payment_requests_owner_insert on public.payment_requests for insert to authenticated with check (user_id = auth.uid());

create or replace function public.verify_admin_access_code(p_code text)
returns boolean language sql security definer set search_path = pg_catalog, public as $$
  select exists(select 1 from public.admin_access_settings where id = true and code_hash = encode(extensions.digest(p_code, 'sha256'), 'hex'));
$$;
revoke all on function public.verify_admin_access_code(text) from public, anon, authenticated;
grant execute on function public.verify_admin_access_code(text) to authenticated;

create or replace function public.change_admin_access_code(p_current_code text, p_new_code text)
returns boolean language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_founder() then raise exception 'PERMISSION_DENIED'; end if;
  if length(coalesce(p_new_code, '')) < 5 or p_new_code !~ '^[0-9]+$' then raise exception 'INVALID_CODE'; end if;
  if not exists(select 1 from public.admin_access_settings where id = true and code_hash = encode(extensions.digest(p_current_code, 'sha256'), 'hex')) then raise exception 'INVALID_CURRENT_CODE'; end if;
  update public.admin_access_settings set code_hash = encode(extensions.digest(p_new_code, 'sha256'), 'hex'), updated_at = now(), updated_by = auth.uid() where id = true;
  insert into public.payment_audit_log(actor_id, action, details) values (auth.uid(), 'admin_access_code_changed', '{}'::jsonb);
  return true;
end;
$$;
revoke all on function public.change_admin_access_code(text,text) from public, anon, authenticated;
grant execute on function public.change_admin_access_code(text,text) to authenticated;

create or replace function public.create_payment_request(p_amount_kopecks bigint)
returns public.payment_requests language plpgsql security definer set search_path = pg_catalog, public as $$
declare s public.payment_settings; r public.payment_requests;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into s from public.payment_settings where enabled = true order by updated_at desc limit 1;
  if s.id is null then raise exception 'SUPPORT_DISABLED'; end if;
  insert into public.payment_requests(user_id, amount_kopecks, sbp_phone_snapshot, recipient_name_snapshot, bank_name_snapshot, payment_code)
  values (auth.uid(), p_amount_kopecks, s.sbp_phone, s.recipient_name, s.bank_name, upper(substr(md5(random()::text || clock_timestamp()::text), 1, 10))) returning * into r;
  return r;
end;
$$;
revoke all on function public.create_payment_request(bigint) from public, anon;
grant execute on function public.create_payment_request(bigint) to authenticated;
