# OrchiLife Public Landing and SBP Support Design

**Date:** 2026-09-13

## Goal
Add a public unauthenticated landing page, manual SBP donation requests, and a server-validated admin access code without replacing Supabase Auth or existing protected application routes.

## Architecture
The root route renders public landing for anonymous users and redirects authenticated users to the existing app. Payment settings and requests live in Supabase with RLS; administrative mutations use security-definer RPCs and existing founder/admin authorization. The initial admin code is `31975`, stored only as a server-side hash and changeable through a protected admin flow.

## Security
Anonymous users may read only enabled public payment settings. Only authenticated users may create and read their own payment requests. Confirmation is atomic and idempotent, and records audit data. No payment provider or card data is introduced.

## Cleanup
Remove only files/routes/imports proven unused by repository-wide reference search. Existing community, profile, messaging, collection, AI, and auth code remains intact.
