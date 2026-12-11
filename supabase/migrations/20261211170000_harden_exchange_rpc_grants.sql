-- Restrict Exchange lifecycle SECURITY DEFINER RPCs to authenticated callers.
-- Supabase default function privileges may grant EXECUTE to anon explicitly;
-- revoking PUBLIC alone does not remove that role-specific grant.
revoke execute on function public.accept_exchange_proposal(uuid) from public, anon;
revoke execute on function public.confirm_exchange_deal_received(uuid) from public, anon;
revoke execute on function public.decline_exchange_proposal(uuid) from public, anon;
revoke execute on function public.mark_exchange_deal_dispatched(uuid) from public, anon;

grant execute on function public.accept_exchange_proposal(uuid) to authenticated;
grant execute on function public.confirm_exchange_deal_received(uuid) to authenticated;
grant execute on function public.decline_exchange_proposal(uuid) to authenticated;
grant execute on function public.mark_exchange_deal_dispatched(uuid) to authenticated;
