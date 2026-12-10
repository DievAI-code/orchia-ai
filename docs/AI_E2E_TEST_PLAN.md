# OrchiLife AI — end-to-end verification plan

This checklist is for an authenticated founder/test account on the Vercel Preview. Do not use production users' remaining quota for repeated test runs.

## Preconditions
- [ ] Preview frontend is built from `feature/orchilife-exchange`.
- [ ] Supabase `gemini-proxy` is deployed with both `gemini-3.8-flash` and temporary legacy `gemini-3.6-flash` in its allowlist.
- [ ] Edge Function secrets exist: `GEMINI_API_KEY` (or `GOOGLE_API_KEY`), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- [ ] The Gemini API key can call `gemini-3.8-flash`.
- [ ] A dedicated signed-in test account has known AI entitlements and enough scan/chat quota.
- [ ] The test account is not a real user's account whose remaining quota should be preserved.

## Functional cases

| Area | Test | Expected result |
|---|---|---|
| AI Assistant | Ask in Russian: `Составь краткий план ухода за фаленопсисом после покупки.` | Relevant Russian answer; no blank response; chat usage increases by exactly 1. |
| AI Doctor — orchid | Upload one clear orchid photo. | Gate returns `is_orchid=true`; structured identification + health diagnosis appear; scan usage increases by exactly 1. |
| AI Doctor — non-orchid | Upload a clear rose/cactus photo. | Gate returns `is_orchid=false`; Stage 2 does not run; UI explains that the image is not an orchid. One scan request is counted because quota is reserved before the gate. |
| AI Doctor — multi-photo | Upload 2–5 photos of the same orchid and add a short symptom description. | One combined diagnosis; selected plant context is retained; one scan usage; result is saved to the selected plant's scan history. |
| Orchid Scanner / Add Orchid | Use the photo-identification flow in Add Orchid. | One gate + one diagnosis pipeline; species and health fields populate; no duplicate quota reservation. |
| Follow-up | Ask a follow-up question after a Doctor result. | Answer uses the prior plant/diagnosis context; chat usage increases by exactly 1. |
| Quota limit | Use a test account at its configured limit. | Edge Function returns `LIMIT_REACHED`; UI shows the limit state; Gemini is not called after a denied reservation. |
| Authentication | Call proxy without a user JWT or with only the anon key. | HTTP 401; no Gemini call; no usage reservation. |
| Model mismatch | Send a model outside the server allowlist. | HTTP 400 `MODEL_NOT_ALLOWED`; no Gemini call. |
| Quota RPC failure | Simulate unavailable/failed `consume_ai_usage` in staging only. | HTTP 500 `USAGE_CHECK_FAILED`; fail closed; no Gemini call. |

## Evidence to record
- Preview URL and commit SHA.
- Test account identifier (keep private; do not paste access tokens).
- Gemini model returned by each response.
- HTTP status/error code for failures.
- Before/after scan and chat counters from the test account only.
- Whether the Doctor result persisted to `plant_scans`.
- Edge Function logs showing action + Gemini status, without tokens, keys, or image data.

## Release gate
- [ ] Text assistant succeeds.
- [ ] Vision test succeeds.
- [ ] Single-photo Doctor succeeds.
- [ ] Multi-photo Doctor succeeds and persists correctly.
- [ ] Add Orchid pipeline succeeds.
- [ ] Follow-up chat succeeds.
- [ ] Limit, unauthenticated, invalid-model, and fail-closed cases behave as expected.
- [ ] No user JWT, API key, service-role key, or image base64 appears in logs or client bundle.

CI contract verification is static and does not replace these live tests. Do not mark AI as end-to-end verified until this checklist is completed on Preview with a dedicated test account.
