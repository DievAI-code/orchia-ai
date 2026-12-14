-- Emit private notifications for Orchi Market proposals, deal transitions, chat messages and report responses.
create or replace function public.notify_marketplace_event()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_recipient uuid; v_actor uuid; v_type text; v_entity uuid; v_entity_type text;
begin
  if tg_table_name = 'marketplace_exchange_proposals' then
    if tg_op = 'INSERT' then
      select user_id into v_recipient from public.marketplace_listings where id = new.listing_id;
      v_actor := new.proposer_id; v_type := 'exchange_proposal';
      v_entity := new.id; v_entity_type := 'exchange_proposal';
    elsif tg_op = 'UPDATE' and old.status is distinct from new.status and new.status in ('accepted','declined') then
      v_recipient := new.proposer_id;
      select user_id into v_actor from public.marketplace_listings where id = new.listing_id;
      v_type := case when new.status = 'accepted' then 'exchange_accepted' else 'exchange_declined' end;
      v_entity := new.id; v_entity_type := 'exchange_proposal';
    else return new;
    end if;
  elsif tg_table_name = 'marketplace_exchange_deals' then
    if tg_op <> 'UPDATE' or old.status is not distinct from new.status then return new; end if;
    v_recipient := case when auth.uid() = new.owner_id then new.proposer_id else new.owner_id end;
    v_actor := auth.uid();
    if v_actor is null or v_actor not in (new.owner_id,new.proposer_id) then
      v_actor := case when new.status = 'completed' then new.proposer_id else new.owner_id end;
      v_recipient := case when v_actor = new.owner_id then new.proposer_id else new.owner_id end;
    end if;
    v_type := case new.status when 'dispatched' then 'exchange_dispatched' when 'completed' then 'exchange_completed' when 'cancelled' then 'exchange_cancelled' else null end;
    if v_type is null then return new; end if;
    v_entity := new.id; v_entity_type := 'exchange_deal';
  elsif tg_table_name = 'messages' then
    select cp.user_id into v_recipient
    from public.conversation_participants cp
    where cp.conversation_id = new.conversation_id and cp.user_id <> new.sender_id
    order by cp.joined_at limit 1;
    v_actor := new.sender_id; v_type := 'message';
    v_entity := new.conversation_id; v_entity_type := 'conversation';
  elsif tg_table_name = 'marketplace_exchange_reports' then
    if tg_op <> 'UPDATE' or (old.status is not distinct from new.status and old.admin_note is not distinct from new.admin_note) then return new; end if;
    v_recipient := new.reporter_id;
    v_actor := null; v_type := 'exchange_report_update';
    v_entity := new.id; v_entity_type := 'exchange_report';
  end if;
  if v_recipient is not null and v_recipient is distinct from v_actor then
    insert into public.notifications(recipient_id,actor_id,type,entity_type,entity_id)
    values (v_recipient,v_actor,v_type,v_entity_type,v_entity);
  end if;
  return new;
end;
$$;

drop trigger if exists marketplace_exchange_proposal_notifications on public.marketplace_exchange_proposals;
create trigger marketplace_exchange_proposal_notifications after insert or update of status on public.marketplace_exchange_proposals for each row execute function public.notify_marketplace_event();
drop trigger if exists marketplace_exchange_deal_notifications on public.marketplace_exchange_deals;
create trigger marketplace_exchange_deal_notifications after update of status on public.marketplace_exchange_deals for each row execute function public.notify_marketplace_event();
drop trigger if exists marketplace_message_notifications on public.messages;
create trigger marketplace_message_notifications after insert on public.messages for each row execute function public.notify_marketplace_event();
drop trigger if exists marketplace_exchange_report_notifications on public.marketplace_exchange_reports;
create trigger marketplace_exchange_report_notifications after update of status, admin_note on public.marketplace_exchange_reports for each row execute function public.notify_marketplace_event();

create or replace function public.admin_update_marketplace_exchange_report(p_report_id uuid,p_status text,p_admin_note text default null)
returns void language plpgsql security definer set search_path = pg_catalog,public,pg_temp as $$
begin
  if auth.uid() is null or not public.is_founder() then raise exception 'FOUNDER_ONLY'; end if;
  if p_status not in ('open','in_review','resolved') then raise exception 'INVALID_REPORT_STATUS'; end if;
  if p_admin_note is not null and char_length(p_admin_note)>3000 then raise exception 'NOTE_TOO_LONG'; end if;
  update public.marketplace_exchange_reports set status=p_status,admin_note=nullif(trim(p_admin_note),''),updated_at=now() where id=p_report_id;
  if not found then raise exception 'REPORT_NOT_FOUND'; end if;
end;
$$;
revoke all on function public.notify_marketplace_event() from public,anon,authenticated;
revoke all on function public.admin_update_marketplace_exchange_report(uuid,text,text) from public,anon;
grant execute on function public.admin_update_marketplace_exchange_report(uuid,text,text) to authenticated;
