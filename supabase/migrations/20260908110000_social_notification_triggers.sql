-- P0: create notifications server-side for valid like/comment events only.
create or replace function public.notify_post_like() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare owner_id uuid;
begin
  select user_id into owner_id from public.posts where id = new.post_id;
  if owner_id is not null and owner_id <> new.user_id then
    insert into public.notifications(recipient_id, actor_id, type, entity_type, entity_id)
    values (owner_id, new.user_id, 'like', 'post', new.post_id);
  end if;
  return new;
end; $$;

create or replace function public.notify_post_comment() returns trigger
language plpgsql security definer set search_path = pg_catalog, public as $$
declare owner_id uuid;
begin
  select user_id into owner_id from public.posts where id = new.post_id;
  if owner_id is not null and owner_id <> new.user_id then
    insert into public.notifications(recipient_id, actor_id, type, entity_type, entity_id)
    values (owner_id, new.user_id, 'comment', 'post', new.post_id);
  end if;
  return new;
end; $$;

drop trigger if exists post_likes_notification_trigger on public.post_likes;
create trigger post_likes_notification_trigger after insert on public.post_likes
for each row execute function public.notify_post_like();
drop trigger if exists post_comments_notification_trigger on public.post_comments;
create trigger post_comments_notification_trigger after insert on public.post_comments
for each row execute function public.notify_post_comment();

revoke all on function public.notify_post_like() from public, anon, authenticated;
revoke all on function public.notify_post_comment() from public, anon, authenticated;