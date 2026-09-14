-- AI quota is mutable only through consume_ai_usage(), never from a browser.
alter table public.ai_usage enable row level security;

drop policy if exists ai_usage_insert_policy on public.ai_usage;
drop policy if exists ai_usage_update_policy on public.ai_usage;
drop policy if exists ai_usage_delete_policy on public.ai_usage;
drop policy if exists ai_usage_insert_own on public.ai_usage;
drop policy if exists ai_usage_update_own on public.ai_usage;
drop policy if exists ai_usage_delete_own on public.ai_usage;

revoke insert, update, delete on public.ai_usage from anon, authenticated;
grant select on public.ai_usage to authenticated;
