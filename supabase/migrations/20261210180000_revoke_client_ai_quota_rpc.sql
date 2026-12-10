-- Quota reservation is performed only by gemini-proxy with the service role.
-- Users must not be able to consume their quota by calling the RPC directly.
revoke execute on function public.consume_ai_usage(uuid,text) from public, anon, authenticated;
grant execute on function public.consume_ai_usage(uuid,text) to service_role;
