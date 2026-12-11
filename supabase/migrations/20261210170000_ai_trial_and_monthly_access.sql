-- One-time 7-day AI trial: 3 scanner, 3 doctor, 10 assistant uses.
-- Paid access is still granted manually by an administrator for 30 days.
create table if not exists public.ai_trial_usage (
  user_id uuid primary key references auth.users(id) on delete cascade,
  trial_started_at timestamptz not null default now(),
  trial_expires_at timestamptz not null default (now() + interval '7 days'),
  scanner_count integer not null default 0 check (scanner_count >= 0),
  doctor_count integer not null default 0 check (doctor_count >= 0),
  assistant_count integer not null default 0 check (assistant_count >= 0),
  updated_at timestamptz not null default now()
);
alter table public.ai_trial_usage enable row level security;
drop policy if exists ai_trial_usage_select_own on public.ai_trial_usage;
create policy ai_trial_usage_select_own on public.ai_trial_usage
  for select to authenticated using (auth.uid() = user_id);
revoke all on public.ai_trial_usage from anon, authenticated;
grant select on public.ai_trial_usage to authenticated;

drop function if exists public.consume_ai_usage(uuid,text);
create function public.consume_ai_usage(p_user_id uuid,p_action text)
returns table(allowed boolean,remaining integer,scan_count integer,chat_count integer,plan text,ai_limit integer)
language plpgsql security definer set search_path = pg_catalog, public
as $$
declare
  v_plan text := 'free';
  v_limit integer := 15;
  v_paid_until timestamptz := '-infinity';
  v_blocked boolean := false;
  v_trial public.ai_trial_usage;
  v_remaining integer := 0;
  v_scan integer := 0;
  v_chat integer := 0;
  v_cap integer;
  v_credits integer := 0;
begin
  if auth.uid() is not null and auth.uid() <> p_user_id then raise exception 'PERMISSION_DENIED'; end if;
  if p_action not in ('scanner','doctor','assistant') then raise exception 'INVALID_ACTION'; end if;

  select coalesce(p.plan,'free'),coalesce(p.ai_limit_override,15)
    into v_plan,v_limit from public.profiles p where p.id=p_user_id;
  select coalesce(e.unlimited_until,'-infinity'::timestamptz),coalesce(e.ai_blocked,false)
    into v_paid_until,v_blocked from public.ai_entitlements e where e.user_id=p_user_id;
  if v_blocked then return query select false,0,0,0,v_plan,v_limit; return; end if;

  insert into public.ai_trial_usage(user_id) values(p_user_id) on conflict(user_id) do nothing;
  select * into v_trial from public.ai_trial_usage where user_id=p_user_id for update;

  if v_plan in ('pro','master_pro') or v_paid_until > now() then
    insert into public.ai_usage(user_id,period,scan_count,chat_count,created_at,updated_at)
      values(p_user_id,to_char(now() at time zone 'UTC','YYYY-MM'),0,0,now(),now())
      on conflict(user_id,period) do nothing;
    if p_action in ('scanner','doctor') then
      update public.ai_usage set scan_count=scan_count+1,updated_at=now()
       where user_id=p_user_id and period=to_char(now() at time zone 'UTC','YYYY-MM')
       returning scan_count,chat_count into v_scan,v_chat;
    else
      update public.ai_usage set chat_count=chat_count+1,updated_at=now()
       where user_id=p_user_id and period=to_char(now() at time zone 'UTC','YYYY-MM')
       returning scan_count,chat_count into v_scan,v_chat;
    end if;
    return query select true,null::integer,v_scan,v_chat,v_plan,v_limit; return;
  end if;

  v_cap := case p_action when 'scanner' then 3 when 'doctor' then 3 else 10 end;
  if now() > v_trial.trial_expires_at
     or (case p_action when 'scanner' then v_trial.scanner_count when 'doctor' then v_trial.doctor_count else v_trial.assistant_count end) >= v_cap then
    select credits into v_credits from public.ai_credit_balances where user_id=p_user_id for update;
    if coalesce(v_credits,0) < 1 then
      return query select false,0,v_trial.scanner_count+v_trial.doctor_count,v_trial.assistant_count,v_plan,v_cap; return;
    end if;
    update public.ai_credit_balances set credits=credits-1,updated_at=now()
      where user_id=p_user_id returning credits into v_credits;
    insert into public.ai_credit_ledger(user_id,delta,balance_after,reason)
      values(p_user_id,-1,v_credits,'ai_usage');
    return query select true,v_credits,v_trial.scanner_count+v_trial.doctor_count,v_trial.assistant_count,v_plan,v_cap; return;
  end if;

  if p_action='scanner' then
    update public.ai_trial_usage set scanner_count=scanner_count+1,updated_at=now() where user_id=p_user_id returning * into v_trial;
  elsif p_action='doctor' then
    update public.ai_trial_usage set doctor_count=doctor_count+1,updated_at=now() where user_id=p_user_id returning * into v_trial;
  else
    update public.ai_trial_usage set assistant_count=assistant_count+1,updated_at=now() where user_id=p_user_id returning * into v_trial;
  end if;
  v_remaining := greatest(0,v_cap - case p_action when 'scanner' then v_trial.scanner_count when 'doctor' then v_trial.doctor_count else v_trial.assistant_count end);
  return query select true,v_remaining,v_trial.scanner_count+v_trial.doctor_count,v_trial.assistant_count,v_plan,v_cap;
end;
$$;
revoke all on function public.consume_ai_usage(uuid,text) from public,anon;
grant execute on function public.consume_ai_usage(uuid,text) to authenticated,service_role;
