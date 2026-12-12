# OrchiLife — release verification plan

Run these checks against the production deployment built from the reviewed `main` commit. Do not use the founder's everyday account or consume real users' remaining AI quota for repeated tests.

## Preconditions
- [ ] Vercel production deployment matches the intended `main` commit SHA.
- [ ] Supabase `gemini-proxy` is ACTIVE, version 50 or newer, with `verify_jwt=true`.
- [ ] Edge Function secrets exist: `GEMINI_API_KEY` (or `GOOGLE_API_KEY`), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] Gemini API key can call the configured primary model; server fallback models remain on the allowlist.
- [ ] A dedicated signed-in test account has known AI entitlements and enough scan/chat quota.
- [ ] Test plants, listings, and users are dedicated fixtures; do not use real marketplace listings or plants.

## AI functional cases

| Area | Test | Expected result |
|---|---|---|
| AI Assistant | Ask in Russian: `Составь краткий план ухода за фаленопсисом после покупки.` | Relevant Russian answer; no blank response; chat usage increases by exactly 1. |
| AI Doctor — orchid | Upload one clear orchid photo, including a non-flowering plant. | Gate returns `is_orchid=true`; structured identification and health diagnosis appear; no rejection solely because flowers are absent. |
| Taxonomy references | Use a photo that produces a clear genus/species candidate. | Exact matches from GBIF, iNaturalist and/or Kew POWO appear as links; no source is shown as a match when the scientific name is not exact. References validate taxonomy, not cultivar or provenance. |
| AI Doctor — non-orchid | Upload a clear rose/cactus photo. | Gate returns `is_orchid=false`; Stage 2 does not run; UI explains that the image is not an orchid. One scan request is counted because quota is reserved before the gate. |
| AI Doctor — multi-photo | Upload 2–5 photos of the same orchid and add a short symptom description. | One combined diagnosis; selected plant context is retained; one scan usage; result is saved to the selected plant's scan history. |
| Orchid Scanner / Add Orchid | Use the photo-identification flow in Add Orchid. | One gate + one diagnosis pipeline; species and health fields populate; no duplicate quota reservation. |
| Follow-up | Ask a follow-up question after a Doctor result. | Answer uses the prior plant/diagnosis context; chat usage increases by exactly 1. |
| Quota limit | Use a test account at its configured limit. | Edge Function returns `LIMIT_REACHED`; UI shows the limit state; Gemini is not called after a denied reservation. |
| Authentication | Call proxy without a user JWT or with only the anon key. | HTTP 401; no Gemini call; no usage reservation. |
| Model mismatch | Send a model outside the server allowlist. | HTTP 400 `MODEL_NOT_ALLOWED`; no Gemini call. |
| Quota RPC failure | Simulate unavailable/failed `consume_ai_usage` in staging only. | HTTP 500 `USAGE_CHECK_FAILED`; fail closed; no Gemini call. |

## Digital passport and ownership transfer

| Area | Test | Expected result |
|---|---|---|
| Passport | Save botanical name, parentage, breeder, origin and source link. | One passport record is stored for the selected plant; source-linked status requires a valid HTTP(S) URL. |
| Timeline privacy | Create several events; mark only some as shareable. | Share setting is persisted per event; private events remain unshared. |
| Listing link | Create a sale/exchange listing linked to an owned plant. | Listing stores the plant ID; linking another user's plant is rejected; a plant cannot have two active/reserved listings. |
| Sale handoff | Complete a linked-plant sale after both buyer and seller confirm. | Order completion and ownership change are atomic; new owner receives passport and only opted-in events; old private events are not exposed. AI chats, scan history, watering logs/schedules, posts and private photo history remain with the previous owner. |
| Barter handoff | Dispatch an accepted exchange; recipient confirms receipt. | Linked plant(s) transfer only at confirmation; no sale commission is charged for barter. |
| Ownership timeline | Transfer the same fixture more than once. | New owner sees anonymized transfer dates/types; participant IDs remain in the protected audit table. |
| Replay/unauthorized transfer | Retry a completed transfer or call RPC as a non-participant. | Transfer is rejected; no duplicate ownership record or ownership change occurs. |

## Evidence to record
- Production URL and commit SHA.
- Test account identifier (keep private; do not paste access tokens).
- Gemini model returned by each response.
- HTTP status/error code for failures.
- Before/after scan and chat counters from the test account only.
- Whether the Doctor result persisted to `plant_scans`.
- Whether the correct plant owner changed after a completed sale/barter.
- Edge Function logs showing action + Gemini status, without tokens, keys, or image data.

## Release gate
- [ ] Build, AI proxy contract, TypeScript, and lint checks pass.
- [ ] Database migrations are applied and migration history matches the repository for the new passport-transfer migrations.
- [ ] Text assistant succeeds.
- [ ] Vision test succeeds.
- [ ] Single-photo and multi-photo Doctor succeed.
- [ ] Taxonomy reference links appear for exact matches and remain optional when no match exists.
- [ ] Add Orchid pipeline and follow-up chat succeed.
- [ ] Passport save, sale transfer, barter transfer, and privacy cases pass with dedicated fixtures.
- [ ] Limit, unauthenticated, invalid-model, and fail-closed cases behave as expected.
- [ ] No user JWT, API key, service-role key, or image base64 appears in logs or client bundle.

CI contract verification is static and does not replace these live tests. Do not mark AI or marketplace ownership transfer as end-to-end verified until the relevant authenticated production checks have been completed.
