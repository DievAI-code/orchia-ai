-- ORCHIDIKA P0 social foundation: follows, notifications and plant references.
alter table public.posts add column if not exists plant_id uuid references public.plants(id) on delete set null;
create index if not exists posts_plant_id_idx on public.posts(plant_id);

create table if not exists public.follows (
  id uuid primary key default gen_random_uuid(),
  follower_id uuid not null references auth.users(id) on delete cascade,
  following_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint follows_no_self check (follower_id <> following_id),
  constraint follows_unique_pair unique (follower_id, following_id)
);
create index if not exists follows_following_idx on public.follows(following_id, created_at desc);
create index if not exists follows_follower_idx on public.follows(follower_id, created_at desc);
alter table public.follows enable row level security;
create policy follows_select_authenticated on public.follows for select to authenticated using (true);
create policy follows_insert_own on public.follows for insert to authenticated with check (follower_id = auth.uid());
create policy follows_delete_own on public.follows for delete to authenticated using (follower_id = auth.uid());

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  type text not null check (type in ('follow','like','comment','reply')),
  entity_type text,
  entity_id uuid,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_recipient_created_idx on public.notifications(recipient_id, created_at desc);
create index if not exists notifications_recipient_read_idx on public.notifications(recipient_id, read_at);
alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications for select to authenticated using (recipient_id = auth.uid());
create policy notifications_update_own on public.notifications for update to authenticated using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create or replace function public.notify_follow() returns trigger language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if new.follower_id <> new.following_id then
    insert into public.notifications(recipient_id, actor_id, type, entity_type, entity_id)
    values (new.following_id, new.follower_id, 'follow', 'profile', new.follower_id);
  end if;
  return new;
end; $$;
create trigger follows_notification_trigger after insert on public.follows for each row execute function public.notify_follow();

create or replace function public.posts_plant_owner_guard() returns trigger language plpgsql set search_path = pg_catalog, public as $$
begin
  if new.plant_id is not null and not exists (select 1 from public.plants p where p.id = new.plant_id and p.user_id = auth.uid()) then
    raise exception 'PLANT_OWNERSHIP_REQUIRED';
  end if;
  return new;
end; $$;
create trigger posts_plant_owner_trigger before insert or update of plant_id on public.posts for each row execute function public.posts_plant_owner_guard();

revoke all on public.notifications from anon;
revoke insert, delete on public.notifications from authenticated;
revoke all on public.follows from anon;