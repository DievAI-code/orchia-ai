-- Secure manual SBP payments and AI access.  This migration deliberately
-- extends the pre-existing Auth/admin-grant model; browsers never write a
-- payment status, credit balance, entitlement, or payment configuration.
create extension if not exists pgcrypto;

create table if not exists public.payment_packages (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9_-]{2,64}$'),
  title_ru text not null,
  title_en text not null,
  amount_kopecks bigint not null check (amount_kopecks > 0),
  credit_grant integer not null default 0 check (credit_grant >= 0),
  unlimited_days integer not null default 0 check (unlimited_days >= 0 and unlimited_days <= 3660),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.ai_credit_balances (
  user_id uuid primary key references auth.users(id) on delete cascade,
  credits integer not null default 0 check (credits >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_entitlements (
  user_id uuid primary key references auth.users(id) on delete cascade,
  unlimited_until timestamptz,
  ai_blocked boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.ai_credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  delta integer not null check (delta <> 0),
  balance_after integer not null check (balance_after >= 0),
  reason text not null check (reason in ('payment_confirmation', 'admin_grant', 'ai_usage', 'adjustment')),
  payment_request_id uuid references public.payment_requests(id),
  actor_id uuid references auth.users(id),
  created_at timestamptz not null default now()
);

create table if not exists public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id),
  action text not null,
  target_user_id uuid references auth.users(id),
  payment_request_id uuid references public.payment_requests(id),
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.payment_requests
  add column if not exists package_code_snapshot text,
  add column if not exists package_title_ru_snapshot text,
  add column if not exists package_title_en_snapshot text,
  add column if not exists credit_grant_snapshot integer not null default 0,
  add column if not exists unlimited_days_snapshot integer not null default 0;

-- Protect all exposed tables even if a dashboard grant exists.
alter table public.payment_packages enable row level security;
alter table public.ai_credit_balances enable row level security;
alter table public.ai_entitlements enable row level security;
alter table public.ai_credit_ledger enable row level security;
alter table public.admin_audit_log enable row level security;

revoke all on public.payment_settings, public.payment_requests, public.payment_audit_log,
  public.admin_access_settings, public.payment_packages, public.ai_credit_balances,
  public.ai_entitlements, public.ai_credit_ledger, public.admin_audit_log from anon, authenticated;
grant select on public.payment_settings, public.payment_packages to anon, authenticated;
grant select on public.payment_requests, public.ai_credit_balances, public.ai_entitlements,
  public.ai_credit_ledger to authenticated;

drop policy if exists payment_requests_owner_insert on public.payment_requests;
drop policy if exists payment_requests_owner_read on public.payment_requests;
create policy payment_requests_owner_read on public.payment_requests for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists payment_packages_public_read on public.payment_packages;
create policy payment_packages_public_read on public.payment_packages for select
  using (active = true);
create policy ai_credit_balances_owner_read on public.ai_credit_balances for select to authenticated
  using ((select auth.uid()) = user_id);
create policy ai_entitlements_owner_read on public.ai_entitlements for select to authenticated
  using ((select auth.uid()) = user_id);
create policy ai_credit_ledger_owner_read on public.ai_credit_ledger for select to authenticated
  using ((select auth.uid()) = user_id);

-- The legacy DB-stored access code must not be usable by browser clients.
revoke all on function public.verify_admin_access_code(text), public.change_admin_access_code(text, text)
  from public, anon, authenticated;
grant execute on function public.verify_admin_access_code(text), public.change_admin_access_code(text, text) to service_role;

-- Replace the preliminary request RPC: package and all grant data are selected
-- server-side and copied into an immutable request snapshot.
drop function if exists public.create_payment_request(bigint);
create function public.create_payment_request(p_package_code text)
returns public.payment_requests
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare v_settings public.payment_settings; v_package public.payment_packages; v_request public.payment_requests;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  select * into v_settings from public.payment_settings where enabled = true order by updated_at desc limit 1;
  if v_settings.id is null then raise exception 'SUPPORT_DISABLED'; end if;
  select * into v_package from public.payment_packages where code = lower(trim(p_package_code)) and active = true;
  if v_package.id is null then raise exception 'PACKAGE_UNAVAILABLE'; end if;
  insert into public.payment_requests (
    user_id, amount_kopecks, currency, type, payment_code, status,
    sbp_phone_snapshot, recipient_name_snapshot, bank_name_snapshot,
    package_code_snapshot, package_title_ru_snapshot, package_title_en_snapshot,
    credit_grant_snapshot, unlimited_days_snapshot
  ) values (
    auth.uid(), v_package.amount_kopecks, 'RUB', v_package.code,
    upper(substr(encode(gen_random_bytes(10), 'hex'), 1, 12)), 'pending',
    v_settings.sbp_phone, v_settings.recipient_name, v_settings.bank_name,
    v_package.code, v_package.title_ru, v_package.title_en,
    v_package.credit_grant, v_package.unlimited_days
  ) returning * into v_request;
  return v_request;
end;
$$;
revoke all on function public.create_payment_request(text) from public, anon;
grant execute on function public.create_payment_request(text) to authenticated;

create function public.admin_update_payment_settings(
  p_sbp_phone text, p_recipient_name text, p_bank_name text, p_qr_image_url text,
  p_instructions_ru text, p_instructions_en text, p_enabled boolean
) returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  if length(trim(coalesce(p_sbp_phone,''))) = 0 or length(trim(coalesce(p_recipient_name,''))) = 0 or length(trim(coalesce(p_bank_name,''))) = 0 then
    raise exception 'INVALID_PAYMENT_SETTINGS';
  end if;
  update public.payment_settings set sbp_phone = trim(p_sbp_phone), recipient_name = trim(p_recipient_name),
    bank_name = trim(p_bank_name), qr_image_url = nullif(trim(coalesce(p_qr_image_url,'')), ''),
    instructions_ru = trim(coalesce(p_instructions_ru,'')), instructions_en = trim(coalesce(p_instructions_en,'')),
    enabled = coalesce(p_enabled,false), updated_at = now(), updated_by = auth.uid();
  if not found then
    insert into public.payment_settings(sbp_phone,recipient_name,bank_name,qr_image_url,instructions_ru,instructions_en,enabled,updated_by)
    values(trim(p_sbp_phone),trim(p_recipient_name),trim(p_bank_name),nullif(trim(coalesce(p_qr_image_url,'')),''),trim(coalesce(p_instructions_ru,'')),trim(coalesce(p_instructions_en,'')),coalesce(p_enabled,false),auth.uid());
  end if;
  insert into public.admin_audit_log(actor_id,action,details) values(auth.uid(),'payment_settings_updated',jsonb_build_object('enabled',coalesce(p_enabled,false)));
end; $$;

create function public.admin_confirm_payment_request(p_request_id uuid)
returns public.payment_requests language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_request public.payment_requests; v_balance integer; v_until timestamptz;
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  select * into v_request from public.payment_requests where id = p_request_id for update;
  if v_request.id is null then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_request.status <> 'pending' then raise exception 'REQUEST_NOT_PENDING'; end if;
  update public.payment_requests set status = 'confirmed', confirmed_at = now(), confirmed_by = auth.uid(), rejection_reason = null
    where id = v_request.id returning * into v_request;
  if v_request.credit_grant_snapshot > 0 then
    insert into public.ai_credit_balances as b(user_id,credits,updated_at) values(v_request.user_id,v_request.credit_grant_snapshot,now())
    on conflict(user_id) do update set credits = b.credits + excluded.credits, updated_at = now()
    returning credits into v_balance;
    insert into public.ai_credit_ledger(user_id,delta,balance_after,reason,payment_request_id,actor_id)
      values(v_request.user_id,v_request.credit_grant_snapshot,v_balance,'payment_confirmation',v_request.id,auth.uid());
  end if;
  if v_request.unlimited_days_snapshot > 0 then
    v_until := now() + make_interval(days => v_request.unlimited_days_snapshot);
    insert into public.ai_entitlements as e(user_id,unlimited_until,updated_at,updated_by)
      values(v_request.user_id,v_until,now(),auth.uid())
    on conflict(user_id) do update set unlimited_until = greatest(coalesce(e.unlimited_until, '-infinity'::timestamptz), excluded.unlimited_until), updated_at = now(), updated_by = auth.uid();
  end if;
  insert into public.admin_audit_log(actor_id,action,target_user_id,payment_request_id,details)
    values(auth.uid(),'payment_request_confirmed',v_request.user_id,v_request.id,jsonb_build_object('credits',v_request.credit_grant_snapshot,'unlimited_days',v_request.unlimited_days_snapshot));
  insert into public.payment_audit_log(actor_id,request_id,action,details) values(auth.uid(),v_request.id,'confirmed','{}'::jsonb);
  return v_request;
end; $$;

create function public.admin_reject_payment_request(p_request_id uuid, p_reason text)
returns public.payment_requests language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_request public.payment_requests;
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  select * into v_request from public.payment_requests where id=p_request_id for update;
  if v_request.id is null then raise exception 'REQUEST_NOT_FOUND'; end if;
  if v_request.status <> 'pending' then raise exception 'REQUEST_NOT_PENDING'; end if;
  update public.payment_requests set status='rejected', rejection_reason=left(trim(coalesce(p_reason,'')),500) where id=v_request.id returning * into v_request;
  insert into public.admin_audit_log(actor_id,action,target_user_id,payment_request_id,details) values(auth.uid(),'payment_request_rejected',v_request.user_id,v_request.id,jsonb_build_object('reason',v_request.rejection_reason));
  insert into public.payment_audit_log(actor_id,request_id,action,details) values(auth.uid(),v_request.id,'rejected',jsonb_build_object('reason',v_request.rejection_reason));
  return v_request;
end; $$;

create function public.admin_adjust_ai_credits(p_user_id uuid, p_delta integer, p_reason text)
returns integer language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_balance integer;
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  if p_delta = 0 or abs(p_delta) > 100000 or length(trim(coalesce(p_reason,''))) = 0 then raise exception 'INVALID_CREDIT_ADJUSTMENT'; end if;
  if p_delta > 0 then
    insert into public.ai_credit_balances as b(user_id,credits,updated_at) values(p_user_id,p_delta,now())
      on conflict(user_id) do update set credits = b.credits + excluded.credits, updated_at = now()
      returning credits into v_balance;
  else
    update public.ai_credit_balances set credits = credits + p_delta, updated_at = now()
      where user_id = p_user_id and credits + p_delta >= 0 returning credits into v_balance;
    if not found then raise exception 'INSUFFICIENT_CREDITS'; end if;
  end if;
  insert into public.ai_credit_ledger(user_id,delta,balance_after,reason,actor_id) values(p_user_id,p_delta,v_balance,'admin_grant',auth.uid());
  insert into public.admin_audit_log(actor_id,action,target_user_id,details) values(auth.uid(),'ai_credits_adjusted',p_user_id,jsonb_build_object('delta',p_delta,'reason',left(trim(p_reason),500),'balance_after',v_balance));
  return v_balance;
end; $$;

-- Browser callers can invoke only the carefully bounded admin RPCs; each
-- independently verifies the short-lived x-admin-grant server-side.
revoke all on function public.admin_update_payment_settings(text,text,text,text,text,text,boolean), public.admin_confirm_payment_request(uuid), public.admin_reject_payment_request(uuid,text), public.admin_adjust_ai_credits(uuid,integer,text) from public, anon;
grant execute on function public.admin_update_payment_settings(text,text,text,text,text,text,boolean), public.admin_confirm_payment_request(uuid), public.admin_reject_payment_request(uuid,text), public.admin_adjust_ai_credits(uuid,integer,text) to authenticated, service_role;

create function public.admin_upsert_payment_package(p_code text, p_title_ru text, p_title_en text, p_amount_kopecks bigint, p_credit_grant integer, p_unlimited_days integer, p_active boolean)
returns public.payment_packages language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_package public.payment_packages;
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  if lower(trim(p_code)) !~ '^[a-z0-9_-]{2,64}$' or length(trim(coalesce(p_title_ru,''))) = 0 or length(trim(coalesce(p_title_en,''))) = 0 or p_amount_kopecks <= 0 or p_credit_grant < 0 or p_unlimited_days < 0 or p_unlimited_days > 3660 then raise exception 'INVALID_PACKAGE'; end if;
  insert into public.payment_packages as p(code,title_ru,title_en,amount_kopecks,credit_grant,unlimited_days,active,updated_at,updated_by)
  values(lower(trim(p_code)),trim(p_title_ru),trim(p_title_en),p_amount_kopecks,p_credit_grant,p_unlimited_days,coalesce(p_active,false),now(),auth.uid())
  on conflict(code) do update set title_ru=excluded.title_ru,title_en=excluded.title_en,amount_kopecks=excluded.amount_kopecks,credit_grant=excluded.credit_grant,unlimited_days=excluded.unlimited_days,active=excluded.active,updated_at=now(),updated_by=auth.uid()
  returning * into v_package;
  insert into public.admin_audit_log(actor_id,action,details) values(auth.uid(),'payment_package_upserted',jsonb_build_object('code',v_package.code,'amount_kopecks',v_package.amount_kopecks));
  return v_package;
end; $$;

create function public.admin_set_ai_entitlement(p_user_id uuid, p_unlimited_until timestamptz, p_ai_blocked boolean)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  insert into public.ai_entitlements as e(user_id,unlimited_until,ai_blocked,updated_at,updated_by)
    values(p_user_id,p_unlimited_until,coalesce(p_ai_blocked,false),now(),auth.uid())
  on conflict(user_id) do update set unlimited_until=excluded.unlimited_until,ai_blocked=excluded.ai_blocked,updated_at=now(),updated_by=auth.uid();
  insert into public.admin_audit_log(actor_id,action,target_user_id,details) values(auth.uid(),'ai_entitlement_set',p_user_id,jsonb_build_object('unlimited_until',p_unlimited_until,'ai_blocked',coalesce(p_ai_blocked,false)));
end; $$;

create function public.admin_set_ai_limit_with_audit(p_user_id uuid, p_limit integer)
returns void language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_old integer;
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  if p_limit < 1 or p_limit > 100000 then raise exception 'INVALID_LIMIT'; end if;
  select ai_limit_override into v_old from public.profiles where id=p_user_id;
  update public.profiles set ai_limit_override=p_limit,updated_at=now() where id=p_user_id;
  if not found then raise exception 'USER_NOT_FOUND'; end if;
  insert into public.admin_audit_log(actor_id,action,target_user_id,details) values(auth.uid(),'ai_limit_set',p_user_id,jsonb_build_object('old',v_old,'new',p_limit));
end; $$;

create function public.admin_list_payment_requests(p_limit integer default 100)
returns setof public.payment_requests language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  return query select * from public.payment_requests order by created_at desc limit greatest(1,least(coalesce(p_limit,100),500));
end; $$;

create function public.admin_list_audit(p_limit integer default 100)
returns setof public.admin_audit_log language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_admin_authorized() then raise exception 'PERMISSION_DENIED'; end if;
  return query select * from public.admin_audit_log order by created_at desc limit greatest(1,least(coalesce(p_limit,100),500));
end; $$;

-- Keep the existing ai_usage table and its counters; extend the authoritative
-- gate so a block always wins, active time access is unlimited, and credits are
-- debited only after the free monthly allowance is exhausted.
drop function if exists public.consume_ai_usage(uuid,text);
create function public.consume_ai_usage(p_user_id uuid, p_action text)
returns table(allowed boolean, remaining integer, scan_count integer, chat_count integer, plan text, ai_limit integer)
language plpgsql security definer set search_path = pg_catalog, public as $$
declare v_period text := to_char(now() at time zone 'UTC','YYYY-MM'); v_plan text; v_limit integer := 15;
  v_scan integer; v_chat integer; v_total integer; v_unlimited_until timestamptz; v_blocked boolean; v_credits integer;
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then raise exception 'PERMISSION_DENIED'; end if;
  if p_action not in ('scan','chat') then raise exception 'INVALID_ACTION'; end if;
  select coalesce(p.plan,'free'), coalesce(p.ai_limit_override,15), coalesce(e.unlimited_until,'-infinity'::timestamptz), coalesce(e.ai_blocked,false)
    into v_plan,v_limit,v_unlimited_until,v_blocked from public.profiles p left join public.ai_entitlements e on e.user_id=p.id where p.id=p_user_id;
  if v_blocked then return query select false,0,0,0,coalesce(v_plan,'free'),v_limit; return; end if;
  insert into public.ai_usage as au(user_id,period,scan_count,chat_count,created_at,updated_at) values(p_user_id,v_period,0,0,now(),now())
    on conflict(user_id,period) do update set updated_at=now() returning au.scan_count,au.chat_count into v_scan,v_chat;
  v_total := coalesce(v_scan,0)+coalesce(v_chat,0);
  if v_plan not in ('pro','master_pro') and v_unlimited_until <= now() and v_total >= greatest(v_limit,1) then
    select credits into v_credits from public.ai_credit_balances where user_id=p_user_id for update;
    if coalesce(v_credits,0) < 1 then return query select false,0,v_scan,v_chat,v_plan,v_limit; return; end if;
    update public.ai_credit_balances set credits=credits-1,updated_at=now() where user_id=p_user_id returning credits into v_credits;
    insert into public.ai_credit_ledger(user_id,delta,balance_after,reason) values(p_user_id,-1,v_credits,'ai_usage');
  end if;
  if p_action='scan' then update public.ai_usage as au set scan_count=au.scan_count+1,updated_at=now() where au.user_id=p_user_id and au.period=v_period returning au.scan_count,au.chat_count into v_scan,v_chat;
  else update public.ai_usage as au set chat_count=au.chat_count+1,updated_at=now() where au.user_id=p_user_id and au.period=v_period returning au.scan_count,au.chat_count into v_scan,v_chat; end if;
  return query select true, case when v_plan in ('pro','master_pro') or v_unlimited_until > now() then null else greatest(0,greatest(v_limit,1)-(v_scan+v_chat)) end, v_scan,v_chat,v_plan,v_limit;
end; $$;
revoke all on function public.consume_ai_usage(uuid,text) from public, anon;
grant execute on function public.consume_ai_usage(uuid,text) to authenticated, service_role;

revoke all on function public.admin_upsert_payment_package(text,text,text,bigint,integer,integer,boolean), public.admin_set_ai_entitlement(uuid,timestamptz,boolean), public.admin_set_ai_limit_with_audit(uuid,integer), public.admin_list_payment_requests(integer), public.admin_list_audit(integer) from public, anon;
grant execute on function public.admin_upsert_payment_package(text,text,text,bigint,integer,integer,boolean), public.admin_set_ai_entitlement(uuid,timestamptz,boolean), public.admin_set_ai_limit_with_audit(uuid,integer), public.admin_list_payment_requests(integer), public.admin_list_audit(integer) to authenticated, service_role;
