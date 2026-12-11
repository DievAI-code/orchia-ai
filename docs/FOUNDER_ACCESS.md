# Founder access policy

OrchiLife Founder is a permanent account-level entitlement, not a subscription or plan.

## Source of truth
- Store `is_founder: true` only in the account's Supabase Auth `raw_app_meta_data`.
- Never use `raw_user_meta_data`, profile columns, client state, email matching, or client-supplied claims for authorization.
- Identify the Founder account by its immutable Supabase Auth UUID.
- Never add a self-service Founder toggle or a normal Admin Panel control to grant/revoke Founder.

## Enforcement
- Server-side feature gates must call `public.has_founder_access(user_id)` using a trusted service-role context before applying paid plans, subscriptions, trials, credits, quotas, or admin feature blocks.
- The resolver is executable only by `service_role`; never expose it to anon/authenticated clients.
- Existing `public.is_founder()` is the session-scoped helper for RLS/admin checks.
- AI quota reservation (`public.consume_ai_usage`) bypasses trial limits, paid entitlements, credits, and AI blocks for Founder without incrementing usage.
- Founder still goes through authentication, ownership checks, RLS, moderation, and privacy rules. It does not grant access to other users' private data.

## Future paid features
Every new paid capability must use the same server-side Founder resolver before billing/entitlement checks. Do not duplicate Founder identity logic in feature code.
