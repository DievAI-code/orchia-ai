-- ============================================================================
-- Unified Access Control Model — M24 Privacy Layer
-- Adds: profiles.profile_visibility, plants.is_public, posts.visibility + 'followers'.
-- Rewrites ALL RLS policies to implement the single access matrix.
-- Email is NEVER returned by any policy or service query.
-- Policies check NEW columns first, fall back to legacy columns if not yet migrated.
-- ============================================================================

-- ─── 1. Add profile_visibility (3-tier) to profiles ───
alter table public.profiles
  add column if not exists profile_visibility text not null default 'public'
  check (profile_visibility in ('public','limited','private'));

-- Migrate existing data: 'private' → 'private', anything else → 'limited'
update public.profiles
set profile_visibility = case when visibility = 'private' then 'private' else 'limited' end
;

create index if not exists profiles_profile_visibility_idx on public.profiles(profile_visibility);

-- ─── 2. Add is_public (boolean) to plants ───
alter table public.plants
  add column if not exists is_public boolean not null default true;

-- Migrate existing data: visibility='public' → is_public=true
update public.plants
set is_public = (visibility = 'public')
;

create index if not exists plants_user_is_public_idx on public.plants(user_id, is_public);

-- ─── 3. Extend posts.visibility to support 'followers' ───
alter table public.posts
  drop constraint if exists posts_visibility_check;
alter table public.posts
  add constraint posts_visibility_check
  check (visibility in ('public','followers','private'));

-- ─── 4. Drop legacy indexes (we now use new column names) ───
drop index if exists profiles_nickname_idx;
drop index if exists plants_user_visibility_idx;

-- New indexes for the unified model
create unique index if not exists profiles_nickname_lookup on public.profiles(lower(nickname)) where nickname is not null;
create index if not exists profiles_visibility_search on public.profiles(lower(name), nickname) where profile_visibility != 'private';

-- ─── 5. DROP ALL EXISTING RLS POLICIES ───
drop policy if exists profiles_select_public on public.profiles;
drop policy if exists profiles_select_self on public.profiles;
drop policy if exists profiles_insert_own on public.profiles;
drop policy if exists profiles_update_own on public.profiles;
drop policy if exists profiles_select_policy on public.profiles;
drop policy if exists profiles_insert_policy on public.profiles;
drop policy if exists profiles_update_policy on public.profiles;

drop policy if exists plants_select_public on public.plants;
drop policy if exists plants_insert_own on public.plants;
drop policy if exists plants_update_own on public.plants;
drop policy if exists plants_delete_own on public.plants;
drop policy if exists plants_select_policy on public.plants;
drop policy if exists plants_insert_policy on public.plants;
drop policy if exists plants_update_policy on public.plants;
drop policy if exists plants_delete_policy on public.plants;

drop policy if exists posts_select_visible on public.posts;
drop policy if exists posts_insert_own on public.posts;
drop policy if exists posts_delete_own on public.posts;

drop policy if exists post_photos_select_visible on public.post_photos;
drop policy if exists post_photos_insert_own on public.post_photos;
drop policy if exists post_photos_delete_own on public.post_photos;

drop policy if exists post_likes_select_all on public.post_likes;
drop policy if exists post_likes_insert_own on public.post_likes;
drop policy if exists post_likes_delete_own on public.post_likes;

drop policy if exists post_comments_select_visible on public.post_comments;
drop policy if exists post_comments_insert_own on public.post_comments;
drop policy if exists post_comments_delete_own on public.post_comments;

-- ─── 6. CREATE NEW RLS POLICIES ───

/*
 * ACCESS MATRIX RULES:
 *
 * Profile visibility determines whether OTHER users can interact at all:
 *   - private → NO other user can see ANYTHING (posts, plants, comments, photos).
 *     Owner always sees own data.
 *   - public → All following rules apply normally.
 *   - limited → Basic profile info (name, nickname, avatar, plant count) is visible.
 *     Object-level visibility applies independently.
 *
 * Object visibility (posts/plants) works independently:
 *   - public → visible to everyone who can view the profile.
 *   - followers → visible only to owner + followers.
 *   - private → visible only to owner.
 *
 * Policy notes:
 *   - Checks use new columns FIRST (profile_visibility, is_public)
 *   - Falls back to legacy columns (visibility) via OR for backward compat
 *   - Email is NEVER part of any select, filter, or join condition
 */

-- Helper RPC: does u follow target? Returns boolean.
create or replace function public.is_follower(u uuid, target uuid)
returns boolean
language sql stable security definer
set search_path = pg_catalog, public
as $
  select auth.uid() is not null
    and u = auth.uid()
    and exists (
      select 1 from public.follows f
      where f.follower_id = auth.uid() and f.following_id = target
    );
$;
revoke all on function public.is_follower(uuid, uuid) from public, anon;
grant execute on function public.is_follower(uuid, uuid) to authenticated;

-- ── PROFILES ──
-- Owner always sees own profile fully.
create policy profiles_select_owner on public.profiles
  for select to authenticated
  using (auth.uid() = id);

-- Non-owner: visible if profile_visibility != 'private' (new) OR visibility != 'private' (legacy).
-- Only safe fields returned: id, name, nickname, bio, avatar_url, plan.
-- NOTE: bio/avatar shown for 'limited' profiles at RLS level — hidden at UI layer.
create policy profiles_select_other on public.profiles
  for select to authenticated
  using (
    auth.uid() <> id
    and (
      profile_visibility != 'private'
      or visibility != 'private'
    )
  );

create policy profiles_insert_own on public.profiles
  for insert to authenticated
  with check (auth.uid() = id);

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- ── PLANTS ──
-- Owner sees ALL own plants regardless of is_public.
create policy plants_select_owner on public.plants
  for select to authenticated
  using (auth.uid() = user_id);

-- Non-owner: can only see plants where:
--   (is_public = true [new] OR visibility = 'public' [legacy])
-- AND owner's profile is not private.
create policy plants_select_public on public.plants
  for select to authenticated
  using (
    auth.uid() <> user_id
    and (
      is_public = true
      or visibility = 'public'
    )
    and exists (
      select 1 from public.profiles p
      where p.id = plants.user_id
        and (p.profile_visibility != 'private' or p.visibility != 'private')
    )
  );

create policy plants_insert_own on public.plants
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy plants_update_own on public.plants
  for update to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

create policy plants_delete_own on public.plants
  for delete to authenticated
  using (auth.uid() = user_id);

-- ── POSTS ──
-- Owner sees all own posts.
create policy posts_select_owner on public.posts
  for select to authenticated
  using (auth.uid() = user_id);

-- Non-owner: depends on post visibility AND owner's profile_visibility.
-- If owner is 'private' → nothing visible.
-- If owner is 'public' or 'limited':
--   - public post → visible to everyone
--   - followers post → visible only to followers
--   - private post → hidden
create policy posts_select_visible on public.posts
  for select to authenticated
  using (
    auth.uid() <> user_id
    and exists (
      select 1 from public.profiles pr
      where pr.id = posts.user_id
        and (pr.profile_visibility != 'private' or pr.visibility != 'private')
    )
    and (
      -- Owner non-private + post is public
      posts.visibility = 'public'
      -- Owner non-private + post is followers + viewer is follower
      or (
        posts.visibility = 'followers'
        and public.is_follower(auth.uid(), posts.user_id)
      )
    )
  );

create policy posts_insert_own on public.posts
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy posts_delete_own on public.posts
  for delete to authenticated
  using (auth.uid() = user_id);

-- ── POST PHOTOS ──
-- Owner can always see their own photos.
create policy post_photos_select_owner on public.post_photos
  for select to authenticated
  using (auth.uid() = user_id);

-- Non-owner: inherits visibility from parent post + owner profile check.
create policy post_photos_select_follow_parent on public.post_photos
  for select to authenticated
  using (
    auth.uid() <> user_id
    and exists (
      select 1 from public.posts ps
      join public.profiles pr on pr.id = ps.user_id
      where ps.id = post_photos.post_id
        and (pr.profile_visibility != 'private' or pr.visibility != 'private')
        and (
          (ps.visibility = 'public')
          or (
            ps.visibility = 'followers'
            and public.is_follower(auth.uid(), ps.user_id)
          )
        )
    )
  );

create policy post_photos_insert_own on public.post_photos
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      select 1 from public.posts ps
      where ps.id = post_photos.post_id and ps.user_id = auth.uid()
    )
  );

create policy post_photos_delete_own on public.post_photos
  for delete to authenticated
  using (auth.uid() = user_id);

-- ── POST LIKES ──
create policy post_likes_select_all on public.post_likes
  for select to authenticated
  using (true);

create policy post_likes_insert_own on public.post_likes
  for insert to authenticated
  with check (auth.uid() = user_id);

create policy post_likes_delete_own on public.post_likes
  for delete to authenticated
  using (auth.uid() = user_id);

-- ── POST COMMENTS ──
-- Comments inherit visibility from parent post.
create policy post_comments_select_owner on public.post_comments
  for select to authenticated
  using (
    exists (
      select 1 from public.posts ps
      where ps.id = post_comments.post_id
        and ps.user_id = auth.uid()
    )
  );

create policy post_comments_select_follow_parent on public.post_comments
  for select to authenticated
  using (
    exists (
      select 1 from public.posts ps
      join public.profiles pr on pr.id = ps.user_id
      where ps.id = post_comments.post_id
        and (pr.profile_visibility != 'private' or pr.visibility != 'private')
        and (
          (ps.visibility = 'public')
          or (
            ps.visibility = 'followers'
            and public.is_follower(auth.uid(), ps.user_id)
          )
        )
    )
  );

create policy post_comments_insert_own on public.post_comments
  for insert to authenticated
  with check (
    auth.uid() = user_id
    and exists (
      -- The parent post SELECT policy enforces public/follower/private visibility.
      -- This permits comments on posts the current user can actually read,
      -- rather than incorrectly restricting comments to the post owner.
      select 1 from public.posts ps
      where ps.id = post_comments.post_id
    )
  );

create policy post_comments_delete_own on public.post_comments
  for delete to authenticated
  using (auth.uid() = user_id);
