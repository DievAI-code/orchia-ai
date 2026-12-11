-- This audit table has RLS enabled with no client policies; keep it server-only.
REVOKE ALL PRIVILEGES ON TABLE public.founder_audit_log FROM anon, authenticated;
