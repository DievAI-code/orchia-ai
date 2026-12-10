-- Founder access is a permanent account-level entitlement, not a subscription.
-- The flag is stored only in auth.users.raw_app_meta_data and is never writable
-- through the client Auth API. Only service_role may query the UUID resolver.
create or replace function public.has_founder_access(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, auth
as $$
  select coalesce(
    exists (
      select 1
      from auth.users u
      where u.id = p_user_id
        and u.raw_app_meta_data ->> 'is_founder' = 'true'
    ),
    false
  );
$$;

revoke all on function public.has_founder_access(uuid) from public, anon, authenticated;
grant execute on function public.has_founder_access(uuid) to service_role;

-- Keep the existing session-scoped helper used by RLS/admin authorization,
-- but make it share the same authoritative app_metadata source.
create or replace function public.is_founder()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select auth.uid() is not null
     and public.has_founder_access(auth.uid());
$$;

-- Founder bypasses all AI trial, subscription, credit, and admin-block limits.
-- The authenticated identity is verified by gemini-proxy before this RPC;
-- the RPC itself remains service_role-only.
create or replace function public.consume_ai_usage(p_user_id uuid, p_action text)
returns table(allowed boolean,remaining integer,scan_count integer,chat_count integer,plan text,ai_limit integer)
language plpgsql
security definer
set search_path = pg_catalog, public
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
  if p_user_id is null then raise exception 'INVALID_USER'; end if;
  if auth.uid() is not null and auth.uid() <> p_user_id then raise exception 'PERMISSION_DENIED'; end if;
  if p_action not in ('scanner','doctor','assistant') then raise exception 'INVALID_ACTION'; end if;

  -- Founder gets every AI capability without consuming quotas or credits.
  if public.has_founder_access(p_user_id) then
    return query select true,null::integer,0,0,'founder'::text,null::integer;
    return;
  end if;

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

revoke all on function public.consume_ai_usage(uuid,text) from public, anon, authenticated;
grant execute on function public.consume_ai_usage(uuid,text) to service_role;

comment on function public.has_founder_access(uuid) is
  'Authoritative Founder entitlement lookup. Read-only auth.users app_metadata check; executable only by service_role.';
comment on function public.consume_ai_usage(uuid,text) is
  'Server-side AI quota reservation. Founder bypasses all limits and does not consume usage or credits.';
