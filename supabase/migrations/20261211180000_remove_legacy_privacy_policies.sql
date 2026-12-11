-- Remove permissive legacy policies that would OR together with the
-- canonical privacy policies created by unified_access_control.
-- Keep profiles_delete_policy intentionally: account/profile deletion remains
-- an owner-only operation and is unrelated to read visibility.

drop policy if exists profiles_select_public on public.profiles;
drop policy if exists profiles_select_policy on public.profiles;
drop policy if exists profiles_select_self on public.profiles;
drop policy if exists profiles_insert_policy on public.profiles;
drop policy if exists profiles_update_policy on public.profiles;

drop policy if exists plants_select_policy on public.plants;
drop policy if exists plants_insert_policy on public.plants;
drop policy if exists plants_update_policy on public.plants;
drop policy if exists plants_delete_policy on public.plants;

-- This legacy policy used USING (true), exposing likes attached to private
-- posts despite the new parent-post visibility policy.
drop policy if exists post_likes_select_all on public.post_likes;
