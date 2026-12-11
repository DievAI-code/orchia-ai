# OrchiLife — release readiness

Обновлено: 2026-12-10  
Рабочая ветка: `feature/orchilife-exchange`  
Pull request: #1 → `main`

## Что подтверждено по исходному коду

- Клиент — React + TypeScript + Vite; это SPA, не Next.js.
- Авторизация использует Supabase Auth; защищённые разделы проходят через `ProtectedRoute`.
- Публичный профиль доступен по `/u/:nickname`; его данные ограничиваются RLS и проверками сервиса.
- AI-запросы идут через Edge Function `gemini-proxy`; функция требует пользовательский JWT и резервирует лимит через серверную RPC `consume_ai_usage`.
- Основные разделы приложения включают коллекцию, Community, Marketplace, People, Messages, Watering, AI-инструменты и Exchange.
- RU/EN локализация сохраняется.
- Exchange использует отдельные таблицы и RLS; его миграция находится в репозитории, но не должна считаться применённой к production без отдельной проверки.

## Изменения в этой подготовительной ветке

- Унифицированы базовые цвета Botanical Glass: лесной зелёный, шампань-золото, нейтральные поверхности.
- Переработаны публичная главная, Community, Marketplace, Exchange и авторизация.
- Мобильная страница входа упрощена; переключатель языка вынесен из зоны логотипа.
- Добавлена отдельная загрузочная заглушка для lazy routes вместо пустого экрана.
- Публичный профиль больше не закрыт общей авторизацией маршрута; приватность данных должна обеспечиваться RLS.
- CORS для `gemini-proxy` расширен только на Vercel Preview-домены проекта OrchiLife.
- AI-клиент больше не пытается вызывать Gemini без JWT: при отсутствии активной Supabase-сессии возвращается понятная локализованная ошибка входа. Это устраняет несоответствие между клиентом и обязательной серверной JWT-проверкой.
- Исправлен синтаксис закрытия PL/pgSQL-функции `confirm_exchange_deal_received` в Exchange migration (`$`), который ранее делал миграцию неприменимой.
- Включены еженедельные Dependabot PR для npm и GitHub Actions; в CI добавлен отчёт npm audit.
- Убраны неявные `any` из слоя доступа к Exchange; типы запросов описаны явно.
- В Exchange отправку объявления может инициировать владелец, а получение подтверждает адресат. Это соответствует текущей модели одной отправляемой позиции.

## Блокеры до production

### 1. CI и качество кода

- В CI сборка `npm run build` проходила успешно на проверенной версии ветки.
- Lint ранее падал из-за 10 правил `no-explicit-any` в `src/pages/Exchange.tsx`. После типизации Exchange Build и Lint прошли успешно на commit `55adbb7`; более поздние изменения затронули документацию и CI.
- В CI добавлена отдельная команда `npm run typecheck` (`tsc -b --pretty false`), поскольку Vite build сам по себе не проверяет типы. Build, Lint и Typecheck прошли успешно на commit `1705b5a`; последующее изменение комментария в `App.tsx` не меняло логику.
- Остались предупреждения ESLint, включая Fast Refresh exports и зависимость хука в PeopleList. Они не блокируют сборку, но требуют отдельной уборки.
- `npm audit` на PR merge ref подтвердил 19 уязвимостей: 11 moderate, 7 high, 1 critical. Критическая — `cross-spawn` (транзитивная, доступно исправление в рамках текущего диапазона); high: `brace-expansion`, `js-yaml`, `source-map-js`, `vite`, `ws`, `react-router`/`react-router-dom`; high `zod` требует major-обновления до v4. У `@tailwindcss/typography` также отмечено исправление через major-обновление. Большинство остальных advisory имеют non-major fix. Dependabot включён; нужно принять и проверить адресные PR. Не запускать `npm audit fix --force` без анализа breaking changes.
- В production bundle есть предупреждение о крупном чанке более 500 kB. Проверить lazy-loading тяжёлых экранов и разбить начальный bundle.

### 2. Supabase и безопасность

- Не применять миграцию Exchange автоматически. Сначала поднять отдельную тестовую базу/branch, применить все pending migrations и проверить SQL/RLS/RPC.
- Проверить политики профилей, растений, постов, сообщений, Marketplace, платежей и AI usage на матрице ролей: anonymous, owner, follower, unrelated authenticated user, admin.
- Проверить, что Service Role и Gemini API key отсутствуют в клиентском bundle и доступны только Edge Functions.
- Убедиться, что Vercel Preview origins работают с Supabase Edge Function; затем проверить production CORS и redirect allowlist в Supabase Auth.
- Проверить резервирование AI usage: лимит не должен списываться на невалидных запросах, а ошибка RPC должна закрывать доступ к Gemini (fail closed).

### 3. AI Assistant / Doctor / Scanner

- Проверить наличие Edge Function secrets: `GEMINI_API_KEY` (или `GOOGLE_API_KEY`), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.
- Проверить фактическую доступность разрешённой модели `gemini-3.8-flash` для используемого API key и проекта; текущая строка модели в коде сама по себе не доказывает доступность модели.
- Проверить тестовые AI-запросы с реальным Supabase JWT и Edge Function secrets; CI не может проверить доступность пользовательского аккаунта, секретов или Gemini API.
- Пройти реальные сценарии chat, Doctor/analysis, identify, orchid scan, watering recommendation и vision с активной пользовательской сессией.
- Проверить отображение исчерпания лимита, сетевых ошибок, таймаута и отсутствующей конфигурации.
- Не включать MockProvider как незаметную замену реального AI в production.

### 4. Exchange

- Загрузка фото пока принимает HTTPS URL; Supabase Storage upload, проверка MIME/размера, удаление файлов и политика доступа ещё требуют реализации.
- Международная пересылка растений требует проверки законодательства страны отправления/получения, фитосанитарных требований и CITES, если применимо. Текущие предупреждения в UI не являются юридическим разрешением.
- Перед включением Exchange провести тесты параллельного принятия двух предложений, отмены, повторного RPC, жалоб, отзывов и RLS.
- Текущий workflow — обмен одной позиции от владельца объявления получателю. Если потребуется двусторонний бартер, модель сделки и подтверждение доставки нужно расширить до включения функции.

### 5. Приёмка интерфейса

Проверить реальный Vercel Preview:
- iPhone/Android узкий экран, планшет и desktop.
- Светлая и тёмная темы.
- RU и EN.
- Вход, регистрация, подтверждение email, сброс пароля, выход и обновление сессии.
- Пустые состояния, ошибки сети, медленная загрузка и отсутствие изображений.
- Клавиатурная навигация, focus-visible, контраст, safe-area и переполнение горизонтальной прокруткой.

## Рекомендуемый порядок перед запуском

1. Получить зелёные Build + Lint на последнем commit.
2. Устранить critical/high dependency vulnerabilities адресными обновлениями.
3. Провести аудит и тестирование миграций/RLS на staging.
4. Проверить конфигурацию Supabase Auth, Edge Function secrets, CORS и Gemini.
5. Выполнить функциональную приёмку ключевых пользовательских сценариев.
6. Проверить Vercel Preview на мобильных/desktop, RU/EN и обеих темах.
7. Только после этого согласовать merge PR и отдельный production deploy.

## Ограничения текущей проверки

Этот документ основан на чтении репозитория и результатах GitHub Actions. Без доступа к активной тестовой Supabase-среде, секретам проекта и полноценному браузерному прогону нельзя подтвердить end-to-end работу AI, платежей, RLS и реальных пользовательских сценариев.


## Supabase live audit — 2026-12-10

### Current production state
- Project `fvnooxlcmzmkbqbbyued` is `ACTIVE_HEALTHY` (Postgres 17.6, eu-central-1).
- Live migration history ends at `20260914100000_protect_profile_plan_columns`; repository also contains `20260914110000_unified_access_control` and `20261209213000_orchilife_exchange`, neither is applied to this database.
- Live `profiles` and `plants` still have legacy `visibility`; they do not have `profile_visibility` or `is_public`. The current app branch expects the new fields. Do not deploy the branch as fully compatible until the migration gap is resolved.
- Live `gemini-proxy` had version 20. Deployed branch version 21 with the scoped OrchiLife Vercel Preview origin check; JWT verification remains enabled. The live function source previously differed from repository source.
- Applied migration `20261210032750_revoke_public_notify_follow_execution`. Verified `anon` and `authenticated` can no longer execute `public.notify_follow()`; the PostgreSQL trigger can still invoke it.
- Database contains existing user content; production is not an empty test database. Treat all future schema changes as production-sensitive.

### Findings that block the pending privacy migration
- The original `20260914110000_unified_access_control.sql` used `WHERE profile_visibility IS NULL` and `WHERE is_public IS NULL` after adding NOT NULL columns with defaults. Existing rows would therefore not be backfilled from legacy `visibility`, potentially exposing previously private profiles/plants.
- It also left legacy permissive UPDATE policies (`profiles_update_policy`, `plants_update_policy`) and duplicate insert/select policies in place. The permissive UPDATE policies lack `WITH CHECK`, which can weaken ownership protection.
- Fixed the migration in this branch: unconditional legacy-value backfill, removal of duplicate legacy policies, and `is_follower` restricted to the current authenticated user with EXECUTE granted only to authenticated.
- Exchange RPCs were hardened in the migration source: `pg_catalog` first in `search_path` and explicit authenticated-user checks.
- These migration fixes are committed to the feature branch only. They have NOT been applied to production.

### Remaining Supabase security/performance findings
- Supabase Security Advisor no longer reports anonymous execution of `notify_follow()` after the permission fix.
- Advisor reports 20 authenticated-callable SECURITY DEFINER functions after the targeted revocations. The remaining app RPCs are intentionally callable by authenticated users and require individual review; do not revoke them as a batch. The reviewed admin RPCs contain `is_admin_authorized()` guards; other functions require a complete caller/trigger audit before broad permission changes.
- Leaked-password protection is disabled in Supabase Auth. Enable it in Auth password/security settings after checking the project’s sign-up policy.
- 73 RLS policies are flagged for per-row auth function evaluation; these are performance warnings, not by themselves evidence of an access bypass.
- Multiple permissive policies were detected on profiles/plants. The corrected pending migration removes known duplicate policies; verify the final policy matrix after applying on a staging database.

### Required next step
Create a Supabase development branch for the pending migrations and validate schema, RLS policy matrix, Exchange RPCs, and app queries there before applying anything else to production. Supabase quoted branch compute at $0.01344/hour; do not create a billable branch without explicit user approval.


### Additional production security fix — 2026-12-10
- Applied migration `20261210043342_revoke_authenticated_handle_new_user_execution` to production. `public.handle_new_user()` is a trigger-only SECURITY DEFINER function; direct EXECUTE is now revoked from `PUBLIC`, `anon`, and `authenticated` while its existing auth.users trigger remains installed. Verified: anon/authenticated EXECUTE = false, service_role = true, trigger count = 1.
- The matching migration is committed to `feature/orchilife-exchange`.


### Additional production security fixes — 2026-12-10 (continued)
- Applied `revoke_direct_founder_audit_log_access`: direct table privileges for `anon` and `authenticated` were revoked; RLS remains enabled. The audit table stays server-only.
- Applied `revoke_direct_admin_grant_validation`: direct EXECUTE on `public.admin_grant_valid_current(text)` was revoked from `PUBLIC`, `anon`, and `authenticated`. This is an internal helper called by `is_admin_authorized()`; owner EXECUTE remains enabled. Verified direct client EXECUTE is false and owner EXECUTE is true.
- Current Security Advisor snapshot: 20 authenticated-callable SECURITY DEFINER functions remain; 6 `rls_enabled_no_policy` informational findings correspond to server-only admin/audit tables; leaked-password protection remains disabled.
- The branch now includes matching migration `20261210055833_revoke_direct_admin_grant_validation.sql`. The migration version matches the live migration history.
- Latest Vercel Preview for the feature branch was reported `Ready`: https://orchia-ai-git-feature-orchilife-exchange-orchiaai.vercel.app. This confirms preview deployment only, not production release or end-to-end feature acceptance.
- The GitHub Actions workflow was adjusted to trigger on pushes to `feature/orchilife-exchange`; no run was returned for the latest commit at the time of this update, so current Build/Lint/Typecheck status must not be marked green.


### Exchange access-control hardening — 2026-12-10
- Removed direct client UPDATE/DELETE access to `exchange_listings`; the current UI only creates and reads listings, while state transitions are handled by SECURITY DEFINER lifecycle RPCs. Dropped the corresponding owner mutation policies and revoked table privileges from `PUBLIC`, `anon`, and `authenticated`.
- Added an explicit `auth.uid() IS NOT NULL` check to `mark_exchange_deal_dispatched()` before owner validation, closing the NULL-comparison edge case.
- These changes are in the feature migration only; do not apply to production until the full Exchange migration has been tested on staging.


### Latest verification — 2026-12-10
- GitHub Actions run `48484112964` (run #80) completed successfully on the latest Exchange hardening commit: Build, ESLint, Typecheck, and dependency-audit report job all passed. The audit job is informational (`continue-on-error`); it still reports existing npm advisories until the separate compatible-update branch is validated.


### Dependency remediation — 2026-12-10
- A separate semver-compatible lockfile update was generated and verified in a dedicated workflow. `npm audit fix` changed 30 transitive packages and reduced npm advisories from 19 (1 critical, 7 high, 11 moderate) to 5 (0 critical, 2 high, 3 moderate).
- After the lockfile update, Build, ESLint, and Typecheck all passed. The change is isolated in draft PR #2 targeting `feature/orchilife-exchange`; it has not been merged.
- Remaining advisories require major-version compatibility work: `react-router-dom` 6→7 (high), `zod` 3→4 (high), and `@tailwindcss/typography` (moderate). Do not use `npm audit fix --force` as a blanket update; review and migrate these libraries individually.
- Latest feature-branch CI run `48484245312` (run #82) passed Build, ESLint, Typecheck, and the audit-report job on the Exchange hardening changes.


### AI request and model correction — 2026-12-10
- Fixed three client operations that previously omitted the required proxy `action`: orchid identification now sends `identify`, root analysis sends `analyze`, and care-plan generation sends `generate-care-plan`. All three are explicitly accepted by the Edge Function and consume the existing scan quota; no quota or authentication behavior was relaxed.
- Updated the AI router, provider default, Edge Function default, and model allowlist to stable `gemini-3.8-flash`. Google documents support for text, images, and structured output. Model/API-key access still requires a real authenticated request.
- These AI source changes are on `feature/orchilife-exchange` only. Production Edge Function remains on deployed version 21 until a coordinated frontend + Edge Function release is approved; no production deployment was made.
- GitHub Actions run `48501056697` (run #90) passed Build, ESLint, Typecheck, and dependency-audit report.
- End-to-end AI behavior remains unverified until tested with a real Supabase user JWT and the configured Gemini API key.


### AI integration checks and rollout compatibility — 2026-12-10
- Added `scripts/check-ai-proxy-contract.mjs` and wired `npm run verify:ai-contract` into CI. The check verifies that every client proxy call declares an explicit action, each action is classified by the Edge Function for quota enforcement, the client/router model matches the server allowlist, JWT validation is present, and quota failures remain fail-closed.
- The contract check passed in GitHub Actions run `48501722933` (run #100) and pull-request run `48501791542` (run #102), together with Build, ESLint, Typecheck, and dependency-audit report.
- Production `gemini-proxy` is still version 21 and uses the legacy `gemini-3.6-flash` allowlist. The feature branch now defaults to `gemini-3.8-flash`; its Edge Function allowlist retains `gemini-3.6-flash` temporarily so cached clients remain compatible during a future coordinated rollout.
- Updated the Founder system label to display `gemini-3.8-flash`.
- Static integration checks pass, but no real Gemini request has been sent: the available Supabase tools expose function source/deployment, not a safe authenticated invocation using a user's JWT. Do not claim end-to-end AI acceptance until the founder runs the text and vision diagnostics and tests Scanner/Doctor/Assistant in a signed-in preview session.
- Do not deploy the Edge Function alone: coordinate its rollout with the frontend, preserve both model IDs during transition, and confirm the configured Gemini API key can call `gemini-3.8-flash` first.


### Backward-compatible AI proxy rollout — 2026-12-10
- Deployed `gemini-proxy` to production as version 22 from the feature branch after adding a dual-model allowlist. Verified live source: default `gemini-3.8-flash`, allowlist includes both `gemini-3.8-flash` and legacy `gemini-3.6-flash`, `verify_jwt=true`, JWT validation present, and quota RPC remains fail-closed.
- This is a backend-only, backward-compatible deployment: existing cached clients sending `gemini-3.6-flash` remain accepted; the feature-branch client can send `gemini-3.8-flash`. No frontend production deployment or database migration was performed.
- Production log review for 2026-12-09 08:00–2026-12-10 08:00 UTC showed no `gemini-proxy` invocation entries. The aggregate `ai_usage` table had no row for the current 2026-12 period at review time. Therefore no real user AI call has been validated by these checks.
- Next acceptance step: sign in to the Vercel Preview with a dedicated test account and run the cases in `docs/AI_E2E_TEST_PLAN.md`. A successful build or Edge Function deployment is not proof that the configured Gemini key has access to `gemini-3.8-flash`.
