-- Trigger functions are invoked by PostgreSQL triggers; they are not public RPC endpoints.
-- Remove direct RPC execution from API roles while preserving trigger execution.
REVOKE EXECUTE ON FUNCTION public.notify_follow() FROM PUBLIC, anon, authenticated;
