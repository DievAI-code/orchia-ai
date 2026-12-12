-- Link each Orchi Market barter deal to a private 1:1 conversation and allow participants to file a report.
alter table public.marketplace_exchange_deals
  add column if not exists conversation_id uuid references public.conversations(id) on delete set null;

create table if not exists public.marketplace_exchange_reports (
  id uuid primary key default gen_random_uuid(),
  deal_id uuid not null references public.marketplace_exchange_deals(id) on delete cascade,
  reporter_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in ('shipping','condition','communication','fraud_suspicion','other')),
  details text not null check (char_length(details) between 10 and 3000),
  status text not null default 'open' check (status in ('open','in_review','resolved')),
  admin_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists marketplace_exchange_reports_status_created_idx
  on public.marketplace_exchange_reports(status, created_at desc);
create index if not exists marketplace_exchange_reports_deal_idx
  on public.marketplace_exchange_reports(deal_id);

alter table public.marketplace_exchange_reports enable row level security;

drop policy if exists "Exchange report participants and founder can read" on public.marketplace_exchange_reports;
create policy "Exchange report participants and founder can read"
  on public.marketplace_exchange_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or public.is_founder());

revoke all on public.marketplace_exchange_reports from anon, authenticated;
grant select on public.marketplace_exchange_reports to authenticated;

create or replace function public.get_or_create_marketplace_exchange_chat(p_deal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.marketplace_exchange_deals%rowtype;
  v_conversation uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;

  select * into v_deal
  from public.marketplace_exchange_deals
  where id = p_deal_id
  for update;

  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if v_user not in (v_deal.owner_id, v_deal.proposer_id) then
    raise exception 'NOT_DEAL_PARTICIPANT';
  end if;
  if v_deal.status in ('cancelled','declined') then
    raise exception 'CHAT_UNAVAILABLE';
  end if;

  if v_deal.conversation_id is not null then
    return v_deal.conversation_id;
  end if;

  insert into public.conversations default values returning id into v_conversation;
  insert into public.conversation_participants(conversation_id, user_id)
    values (v_conversation, v_deal.owner_id), (v_conversation, v_deal.proposer_id)
    on conflict do nothing;

  update public.marketplace_exchange_deals
  set conversation_id = v_conversation, updated_at = now()
  where id = p_deal_id;

  return v_conversation;
end;
$$;

create or replace function public.report_marketplace_exchange_issue(
  p_deal_id uuid,
  p_category text,
  p_details text
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_deal public.marketplace_exchange_deals%rowtype;
  v_report uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  if p_category not in ('shipping','condition','communication','fraud_suspicion','other') then
    raise exception 'INVALID_REPORT_CATEGORY';
  end if;
  if p_details is null or char_length(trim(p_details)) < 10 or char_length(p_details) > 3000 then
    raise exception 'INVALID_REPORT_DETAILS';
  end if;

  select * into v_deal from public.marketplace_exchange_deals where id = p_deal_id;
  if not found then raise exception 'DEAL_NOT_FOUND'; end if;
  if v_user not in (v_deal.owner_id, v_deal.proposer_id) then
    raise exception 'NOT_DEAL_PARTICIPANT';
  end if;
  if v_deal.status in ('cancelled','declined') then
    raise exception 'REPORT_UNAVAILABLE';
  end if;

  insert into public.marketplace_exchange_reports(deal_id, reporter_id, category, details)
  values (p_deal_id, v_user, p_category, trim(p_details))
  returning id into v_report;
  return v_report;
end;
$$;

revoke all on function public.get_or_create_marketplace_exchange_chat(uuid) from public, anon;
revoke all on function public.report_marketplace_exchange_issue(uuid,text,text) from public, anon;
grant execute on function public.get_or_create_marketplace_exchange_chat(uuid) to authenticated;
grant execute on function public.report_marketplace_exchange_issue(uuid,text,text) to authenticated;
