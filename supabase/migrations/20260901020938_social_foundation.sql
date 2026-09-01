alter table public.profiles
  add column if not exists nickname text,
  add column if not exists bio text,
  add column if not exists visibility text not null default 'public';

alter table public.profiles
  drop constraint if exists profiles_nickname_format_check;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_nickname_format_check'
  ) then
    alter table public.profiles
      add constraint profiles_nickname_format_check
      check (nickname is null or nickname ~ '^[a-z0-9_]{3,30}$');
  end if;
end;
$$;

alter table public.profiles
  drop constraint if exists profiles_visibility_check;
alter table public.profiles
  add constraint profiles_visibility_check
  check (visibility in ('public','private'));

create unique index if not exists profiles_nickname_key
  on public.profiles (lower(nickname)) where nickname is not null;
create index if not exists profiles_nickname_idx
  on public.profiles (lower(nickname)) where nickname is not null;

alter table public.plants
  add column if not exists visibility text not null default 'private';
alter table public.plants
  drop constraint if exists plants_visibility_check;
alter table public.plants
  add constraint plants_visibility_check
  check (visibility in ('public','private'));
create index if not exists plants_user_visibility_idx
  on public.plants (user_id, visibility);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversation_participants (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  joined_at timestamptz not null default now(),
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);

create index if not exists conversations_updated_at_idx
  on public.conversations (updated_at desc);
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at desc);
create index if not exists participants_user_idx
  on public.conversation_participants (user_id);

alter table public.profiles enable row level security;
alter table public.plants enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_participants enable row level security;
alter table public.messages enable row level security;

drop policy if exists profiles_select_public on public.profiles;
create policy profiles_select_public on public.profiles
  for select to authenticated
  using (auth.uid() <> id and visibility = 'public');

drop policy if exists profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (auth.uid() = id);

drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists plants_select_public on public.plants;
create policy plants_select_public on public.plants
  for select to authenticated
  using (
    auth.uid() = user_id
    or (
      visibility = 'public'
      and exists (
        select 1 from public.profiles p
        where p.id = plants.user_id and p.visibility = 'public'
      )
    )
  );

drop policy if exists plants_insert_own on public.plants;
create policy plants_insert_own on public.plants
  for insert to authenticated
  with check (auth.uid() = user_id);

drop policy if exists plants_update_own on public.plants;
create policy plants_update_own on public.plants
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id and visibility in ('public','private'));

drop policy if exists plants_delete_own on public.plants;
create policy plants_delete_own on public.plants
  for delete to authenticated
  using (auth.uid() = user_id);

drop policy if exists conversations_select_member on public.conversations;
create policy conversations_select_member on public.conversations
  for select to authenticated
  using (exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = conversations.id
      and cp.user_id = auth.uid()
  ));

drop policy if exists participants_select_own on public.conversation_participants;
create policy participants_select_own on public.conversation_participants
  for select to authenticated
  using (user_id = auth.uid());

drop policy if exists participants_insert_own on public.conversation_participants;
create policy participants_insert_own on public.conversation_participants
  for insert to authenticated
  with check (user_id = auth.uid());

drop policy if exists messages_select_member on public.messages;
create policy messages_select_member on public.messages
  for select to authenticated
  using (exists (
    select 1 from public.conversation_participants cp
    where cp.conversation_id = messages.conversation_id
      and cp.user_id = auth.uid()
  ));

drop policy if exists messages_insert_own on public.messages;
create policy messages_insert_own on public.messages
  for insert to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversation_participants cp
      where cp.conversation_id = messages.conversation_id
        and cp.user_id = auth.uid()
    )
  );