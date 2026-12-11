-- Manual SBP support: any amount, with optional AI access request.
-- Payment confirmation records the donation only. AI access is granted separately by an administrator.
alter table public.payment_requests
  add column if not exists requested_access text not null default 'support_only'
  check (requested_access in ('support_only','assistant','doctor','scanner','all_ai'));

create or replace function public.create_support_request(
  p_amount_kopecks bigint,
  p_requested_access text default 'support_only'
) returns public.payment_requests
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_settings public.payment_settings;
  v_request public.payment_requests;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_amount_kopecks < 1000 or p_amount_kopecks > 100000000 then
    raise exception 'INVALID_AMOUNT';
  end if;
  if p_requested_access not in ('support_only','assistant','doctor','scanner','all_ai') then
    raise exception 'INVALID_ACCESS_REQUEST';
  end if;
  if p_requested_access = 'all_ai' and p_amount_kopecks <> 20000 then
    raise exception 'MONTHLY_PRICE_IS_200';
  end if;
  select * into v_settings
    from public.payment_settings
   where enabled = true
   order by updated_at desc
   limit 1;
  if v_settings.id is null then raise exception 'SUPPORT_DISABLED'; end if;

  insert into public.payment_requests (
    user_id, amount_kopecks, currency, type, payment_code, status,
    sbp_phone_snapshot, recipient_name_snapshot, bank_name_snapshot,
    package_code_snapshot, package_title_ru_snapshot, package_title_en_snapshot,
    credit_grant_snapshot, unlimited_days_snapshot, requested_access
  ) values (
    auth.uid(), p_amount_kopecks, 'RUB', 'donation',
    upper(substr(encode(extensions.gen_random_bytes(10), 'hex'), 1, 12)), 'pending',
    v_settings.sbp_phone, v_settings.recipient_name, v_settings.bank_name,
    null, 'Поддержка проекта', 'Project support', 0, 0, p_requested_access
  ) returning * into v_request;
  return v_request;
end;
$$;

revoke all on function public.create_support_request(bigint,text) from public, anon;
grant execute on function public.create_support_request(bigint,text) to authenticated;
