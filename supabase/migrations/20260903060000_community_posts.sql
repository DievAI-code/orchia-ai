-- ============================================================================
-- Community posts (Phase 8.3B) — minimal social foundation for Community feed.
-- Adds: posts, post_photos, post_likes, post_comments.
-- Reuses existing profiles (nickname/visibility) and messaging RPCs.
-- No changes to existing tables/policies. Photos stored as data-URL strings
-- (project has no storage buckets), mirroring plant_photos.image_url usage.
-- ============================================================================

create table if not exists public.posts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  visibility text not null default 'public' check (visibility in ('public', 'private')),
  created_at timestamptz not null default now()
);
create index if not exists posts_created_at_idx on public.posts (created_at desc);
create index if not exists posts_user_id_idx on public.posts (user_id);

create table if not exists public.post_photos (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- Data-URL (base64) photos; bounded to keep rows reasonable (~300 KB).
  image_url text not null check (char_length(image_url) between 8 and 400000),
  created_at timestamptz not null default now()
);
create index if not exists post_photos_post_id_idx on public.post_photos (post_id);

create table if not exists public.post_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.posts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);
create index if not exists post_likes_post_id_idx on public.post_likes (post_id);

create table if not exists public.post_comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now()
);
create index if not exists post_comments_post_id_idx on public.post_comments (post_id);

alter table public.posts enable row level security;
alter table public.post_photos enable row level security;
alter table public.post_likes enable row level security;
alter table public.post_comments enable row level security;

-- posts: visible if own, or public post of a public profile.
create policy posts_select_visible on public.posts
  for select to authenticated
  using (
    auth.uid() = user_id
    or (
      visibility = 'public'
      and exists (
        select 1 from public.profiles pr
        where pr.id = posts.user_id and pr.visibility = 'public'
      )
    )
  );

create policy posts_insert_own on public.posts
  for insert to authenticated
  with check (auth.uid() = user_id);

-- Posts are immutable by design (no UPDATE policy): edit = delete + repost.
create policy posts_delete_own on public.posts
  for delete to authenticated
  using (auth.uid() = user_id);

-- post_photos: follow the visibility of the parent post.
create policy post_photos_select_visible on public.post_photos
  for select to authenticated
  using (
    auth.uid() = user_id
    or exists (
      select 1 from public.posts ps join public.profiles pr on pr.id = ps.user_id
      where ps.id = post_id
        and ps.visibility = 'public'
        and pr.visibility = 'public'
    )
  );

create policy post_photos_insert_own on public.post_photos
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.posts ps
      where ps.id = post_id and ps.user_id = auth.uid()
    )
  );

create policy post_photos_delete_own on public.post_photos
  for delete to authenticated
  using (auth.uid() = user_id);

-- post_likes: any authenticated user may see likes; manage only their own.
create policy post_likes_select_all on public.post_likes
  for select to authenticated
  using (true);

create policy post_likes_insert_own on public.post_likes
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy post_likes_delete_own on public.post_likes
  for delete to authenticated
  using (auth.uid() = user_id);

-- post_comments: visible when the parent post is visible; author-scoped writes.
create policy post_comments_select_visible on public.post_comments
  for select to authenticated
  using (
    exists (
      select 1 from public.posts ps
      where ps.id = post_id
        and (
          ps.user_id = auth.uid()
          or (
            ps.visibility = 'public'
            and exists (
              select 1 from public.profiles pr
              where pr.id = ps.user_id and pr.visibility = 'public'
            )
          )
        )
    )
  );

create policy post_comments_insert_own on public.post_comments
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.posts ps
      where ps.id = post_id
        and (
          ps.user_id = auth.uid()
          or (
            ps.visibility = 'public'
            and exists (
              select 1 from public.profiles pr
              where pr.id = ps.user_id and pr.visibility = 'public'
            )
          )
        )
    )
  );

create policy post_comments_delete_own on public.post_comments
  for delete to authenticated
  using (auth.uid() = user_id);

-- ------------------------------------------------- grants (convention) ----
revoke all on public.posts from anon, public;
revoke all on public.post_photos from anon, public;
revoke all on public.post_likes from anon, public;
revoke all on public.post_comments from anon, public;

grant select, insert, delete on public.posts to authenticated, service_role;
grant select, insert, delete on public.post_photos to authenticated, service_role;
grant select, insert, delete on public.post_likes to authenticated, service_role;
grant select, insert, delete on public.post_comments to authenticated, service_role;
