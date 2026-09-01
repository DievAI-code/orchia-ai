-- ============================================================================
-- Migration: social_messaging
-- Purpose: Safe server-side RPCs for the Social/Messaging frontend.
--
-- Why RPCs are required:
--   * conversations has NO INSERT policy (by design). Creating a conversation
--     is only possible through this SECURITY DEFINER function.
--   * conversation_participants_select_own lets a client read ONLY its own
--     participant rows, so the "other participant" of a 1:1 chat is not
--     readable directly. list_my_conversations() exposes exactly the other
--     participant + last message to the current user and nothing else.
--
-- Security model (mirrors existing founder RPC patterns):
--   * SECURITY DEFINER + fixed search_path = public.
--   * Every function scopes data strictly to auth.uid(); ids are never taken
--     from the client for authorization.
--   * EXECUTE revoked from public/anon, granted only to authenticated.
--   * No service_role anywhere in the browser.
--
-- Does NOT modify: 20260901020938_social_foundation.sql,
--                  20260901020946_handle_new_user.sql, or any other applied
--                  migration. Does NOT relax any RLS policy.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- start_conversation(p_other_user_id uuid) -> uuid
-- Returns an existing 1:1 conversation id or atomically creates a new one.
-- current_user is always auth.uid(); p_other_user_id is NOT trusted as the
-- acting user -- it is only the target the caller wants to talk to.
-- ----------------------------------------------------------------------------
create or replace function public.start_conversation(p_other_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me          uuid := auth.uid();
  v_conversation uuid;
begin
  if v_me is null then
    raise exception 'PERMISSION_DENIED: not authenticated';
  end if;

  if p_other_user_id is null then
    raise exception 'INVALID_TARGET: other user id is required';
  end if;

  if p_other_user_id = v_me then
    raise exception 'INVALID_TARGET: cannot start a conversation with yourself';
  end if;

  -- Both users must have a profile.
  if not exists (select 1 from public.profiles where id = v_me) then
    raise exception 'PROFILE_MISSING: your profile does not exist';
  end if;
  if not exists (select 1 from public.profiles where id = p_other_user_id) then
    raise exception 'PROFILE_MISSING: target user has no profile';
  end if;

  -- Reuse an existing 1:1 conversation between the pair (order-insensitive).
  select cp.conversation_id into v_conversation
    from public.conversation_participants cp
   where cp.user_id = v_me
     and exists (
       select 1
         from public.conversation_participants other
        where other.conversation_id = cp.conversation_id
          and other.user_id = p_other_user_id
     )
   limit 1;

  if v_conversation is not null then
    return v_conversation;
  end if;

  -- Create conversation + participants atomically.
  insert into public.conversations default values
    returning id into v_conversation;

  insert into public.conversation_participants (conversation_id, user_id)
  values (v_conversation, v_me), (v_conversation, p_other_user_id);

  return v_conversation;
end;
$$;

revoke all on function public.start_conversation(uuid) from public, anon;
grant execute on function public.start_conversation(uuid) to authenticated, service_role;


-- ----------------------------------------------------------------------------
-- list_my_conversations() -> current user's 1:1 conversations with the other
-- participant's safe public fields and the last message. Strictly scoped to
-- auth.uid().
-- ----------------------------------------------------------------------------
create or replace function public.list_my_conversations()
returns table (
  conversation_id uuid,
  other_user_id uuid,
  other_name text,
  other_nickname text,
  other_avatar_url text,
  last_message text,
  last_message_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'PERMISSION_DENIED: not authenticated';
  end if;

  return query
  select
    c.id                              as conversation_id,
    other.user_id                     as other_user_id,
    other_p.name                      as other_name,
    other_p.nickname                  as other_nickname,
    other_p.avatar_url                as other_avatar_url,
    lm.body                           as last_message,
    lm.created_at                     as last_message_at
  from public.conversations c
  join public.conversation_participants me
    on me.conversation_id = c.id and me.user_id = v_me
  join public.conversation_participants other
    on other.conversation_id = c.id and other.user_id <> v_me
  join public.profiles other_p
    on other_p.id = other.user_id
  left join lateral (
    select m.body, m.created_at
      from public.messages m
     where m.conversation_id = c.id
     order by m.created_at desc
     limit 1
  ) lm on true
  order by coalesce(lm.created_at, c.updated_at) desc;
end;
$$;

revoke all on function public.list_my_conversations() from public, anon;
grant execute on function public.list_my_conversations() to authenticated, service_role;

-- ----------------------------------------------------------------------------
-- get_conversation_messages(p_conversation_id uuid) -> messages of a
-- conversation the caller is a member of, joined with sender safe fields.
-- Returns nothing (no rows, no leak) if the caller is not a participant.
-- ----------------------------------------------------------------------------
create or replace function public.get_conversation_messages(p_conversation_id uuid)
returns table (
  id uuid,
  conversation_id uuid,
  sender_id uuid,
  sender_name text,
  sender_nickname text,
  sender_avatar_url text,
  body text,
  created_at timestamptz,
  edited_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_me uuid := auth.uid();
begin
  if v_me is null then
    raise exception 'PERMISSION_DENIED: not authenticated';
  end if;

  if not exists (
    select 1 from public.conversation_participants cp
     where cp.conversation_id = p_conversation_id and cp.user_id = v_me
  ) then
    return query select
      m.id, m.conversation_id, m.sender_id,
      null::text, null::text, null::text,
      m.body, m.created_at, m.edited_at
      from public.messages m where false;
    return;
  end if;

  return query
  select
    m.id,
    m.conversation_id,
    m.sender_id,
    sp.name          as sender_name,
    sp.nickname      as sender_nickname,
    sp.avatar_url    as sender_avatar_url,
    m.body,
    m.created_at,
    m.edited_at
  from public.messages m
  left join public.profiles sp on sp.id = m.sender_id
  where m.conversation_id = p_conversation_id
  order by m.created_at asc;
end;
$$;

revoke all on function public.get_conversation_messages(uuid) from public, anon;
grant execute on function public.get_conversation_messages(uuid) to authenticated, service_role;

-- ============================================================================
-- SECURITY FIX (S1): prevent UUID-based conversation joining.
-- `participants_insert_own` (created by 20260901020938_social_foundation,
-- with check user_id = auth.uid()) let any authenticated user insert their own
-- participant row into an ARBITRARY conversation given only its UUID. Because
-- messages_select_member / get_conversation_messages rely on participant membership,
-- that would let an attacker join a conversation they were never invited to and
-- read private messages. Opening this policy removes that direct join capability.
-- The ONLY legitimate way to create/add participants is start_conversation().
-- That function is SECURITY DEFINER running as the table owner, which bypasses
-- RLS (no FORCE ROW LEVEL SECURITY is enabled on this table), so removing this
-- INSERT policy does NOT break start_conversation()'s own participant inserts.
-- All other participation data (list_my_conversations / get_conversation_messages)
-- is exposed only through the SECURITY DEFINER RPCs scoped to auth.uid().

drop policy if exists participants_insert_own on public.conversation_participants;
