-- Friend requests are distinct from follows: follows remain one-way,
-- while a friendship is established only after the recipient accepts.
create table if not exists public.friend_requests (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friend_requests_not_self check (requester_id <> recipient_id)
);

create unique index if not exists friend_requests_one_pending_pair
  on public.friend_requests (requester_id, recipient_id)
  where status = 'pending';
create index if not exists friend_requests_recipient_pending
  on public.friend_requests (recipient_id, created_at desc)
  where status = 'pending';
create index if not exists friend_requests_requester_pending
  on public.friend_requests (requester_id, created_at desc)
  where status = 'pending';

alter table public.friend_requests enable row level security;

drop policy if exists friend_requests_select_participant on public.friend_requests;
create policy friend_requests_select_participant
  on public.friend_requests for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = recipient_id);

drop policy if exists friend_requests_insert_requester on public.friend_requests;
create policy friend_requests_insert_requester
  on public.friend_requests for insert to authenticated
  with check (
    auth.uid() = requester_id
    and requester_id <> recipient_id
    and exists (
      select 1 from public.profiles p
      where p.id = recipient_id
        and p.profile_visibility <> 'private'
    )
  );

drop policy if exists friend_requests_update_recipient on public.friend_requests;
create policy friend_requests_update_recipient
  on public.friend_requests for update to authenticated
  using (auth.uid() = recipient_id and status = 'pending')
  with check (auth.uid() = recipient_id and status in ('accepted', 'declined'));

drop policy if exists friend_requests_delete_requester on public.friend_requests;
create policy friend_requests_delete_requester
  on public.friend_requests for delete to authenticated
  using (auth.uid() = requester_id and status = 'pending');

grant select, insert, update, delete on public.friend_requests to authenticated;
revoke all on public.friend_requests from anon;
