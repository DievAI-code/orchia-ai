-- Internal helper used only by is_admin_authorized(). Do not expose token-hash validation as a public RPC.
REVOKE EXECUTE ON FUNCTION public.admin_grant_valid_current(text) FROM PUBLIC, anon, authenticated;
