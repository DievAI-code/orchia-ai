alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array['follow','like','comment','reply','friend_request']::text[]));

create or replace function public.notify_friend_request_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'pending' then
    insert into public.notifications (recipient_id, actor_id, type, entity_type, entity_id)
    values (new.recipient_id, new.requester_id, 'friend_request', 'friend_request', new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.notify_friend_request_created() from public, anon, authenticated;

drop trigger if exists trg_notify_friend_request_created on public.friend_requests;
create trigger trg_notify_friend_request_created
after insert on public.friend_requests
for each row execute function public.notify_friend_request_created();
