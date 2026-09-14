# OrchiLife Public Landing and SBP Implementation Plan

> **For agentic workers:** Execute inline in this session with verification checkpoints.

**Goal:** Build the public OrchiLife entry point, secure manual SBP workflow, changeable admin code, and safe unused-layer cleanup.

**Architecture:** Preserve Supabase Auth and existing routes. Add a public landing route, Supabase tables/RLS/RPCs, and focused UI/services using existing i18n and admin authorization.

**Tech Stack:** React, TypeScript, React Router, Supabase SQL/RPC, existing Tailwind UI.

**Spec:** `docs/superpowers/specs/2026-09-13-orchilife-public-sbp-design.md`

## Global Constraints
- Do not replace Supabase Auth.
- Do not use payment providers.
- Money is integer kopecks and `RUB`.
- No fake login, fake payment, or mock production data.
- Preserve existing protected routes and RU/EN i18n.

### Task 1: Database security layer
**Files:** Create migration under `supabase/migrations/`.
- Add `payment_settings`, `payment_requests`, and audit records.
- Add RLS for public settings and owner-only requests.
- Add server-side admin code hash initialization for `31975`.
- Add RPCs for code verification/change, request creation, and atomic confirm/reject.

### Task 2: Public landing and routing
**Files:** Create `src/pages/PublicLanding.tsx`; modify `src/App.tsx`, `src/i18n/locales/ru.ts`, `src/i18n/locales/en.ts`.
- Render landing at `/` for anonymous users.
- Redirect authenticated users to the existing app entry.
- Add CTA links to `/auth` and a support modal.

### Task 3: SBP support flow
**Files:** Create focused payment service/components; modify landing page and Supabase types if required.
- Load enabled public settings from Supabase.
- Offer fixed RUB amounts and custom integer-kopeck amount.
- Require existing Supabase session before creating a pending request.
- Show payment code and confirmation status.

### Task 4: Admin code and settings integration
**Files:** Modify existing admin route/service/UI only where existing patterns support it.
- Initial code `31975` is never exposed to frontend source.
- Verify/change through protected RPC with audit logging.
- Add payment settings/request controls to existing admin surface where available.

### Task 5: Unused-layer cleanup
- Search imports, route references, package scripts, and dynamic imports.
- Remove only unreachable unused files/layers, preserving current modified files unless proven dead.
- Re-run TypeScript/build/lint after each deletion batch.

### Task 6: Verification
- Run `npm run build`, `npm run lint`, TypeScript validation.
- Exercise anonymous `/`, authenticated redirect, auth links, SBP settings, request creation, owner RLS, admin code change, atomic confirmation, and mobile layout.
