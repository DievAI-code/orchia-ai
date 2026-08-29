# M17 — ORCHIA AI Premium UX Architecture

> ORCHIA AI должен восприниматься не как набор функций,
> а как **«Моя цифровая экосистема для орхидей»**.
>
> **FREE FIRST. SUPPORT OPTIONAL. PREMIUM FEEL.**

This document describes the M17 premium UX architecture: navigation, screens,
user flows, Collection, AI Doctor, Community, Marketplace, monetization,
responsive behaviour, and future backend requirements.

---

## 1. Information Architecture

### Desktop — left sidebar navigation

Sidebar is grouped into logical sections, is compact, premium and glassy,
with an active state, tooltips (`aria-label`/`title`) and a user card at the
bottom.

- **MAIN**
  - 🏠 Dashboard (`home`)
  - 🌱 My Collection (`collection`)
  - 🩺 AI Doctor (`scanner`)
- **COMMUNITY**
  - 💬 Community (`community`)
- **DISCOVER**
  - 🛍 Marketplace (`marketplace`)
  - 📖 Knowledge (`knowledge`)
- **SYSTEM**
  - ⚙ Settings (`settings`)
- **SUPPORT**
  - 🔔 Notifications (`notifications`)
  - 💎 My Level / Support ORCHIA (`support`)
  - 📢 Advertising & Partnerships (`advertising`)

Bottom of the sidebar: current user — avatar, display name, Free/Pro status,
and a quick shortcut to the profile.

### Mobile — bottom navigation bar

A fixed bottom bar with the core destinations (Dashboard, Collection,
AI Doctor center floating action, Community, Settings) plus a compact system
to reach the remaining sections from the Dashboard.

---

## 2. Screens

| Tab | Component | Status |
| --- | --- | --- |
| Dashboard | inline in `Index.tsx` (`home`) | ✅ implemented |
| My Collection | inline + `OrchidCard` / `AddOrchidWizard` | ✅ implemented |
| AI Doctor | inline (`scanner`) + multi-photo pipeline | ✅ implemented |
| Community | `m17/Community` | ✅ UI + empty state (no fake backend) |
| Marketplace | `m17/Marketplace` | ✅ premium shell + empty state |
| Knowledge | `m17/Knowledge` | ✅ shell + empty state |
| Settings | `m17/Settings` | ✅ implemented |
| Notifications | `m17/NotificationsScreen` | ✅ shell + empty state |
| My Level / Support | `m17/SupportScreen` | ✅ implemented (СБП transfer) |
| Advertising | `m17/AdvertisingScreen` | ✅ UI + service layer stub |
| Monetization | `m17/Monetization` | ✅ rendered in Settings |

---

## 3. Dashboard

The central screen. Header ("Good morning"/"Добрый день"), subheading
("Let's take care of your orchids."), the stat row:

- **Plants** — total count
- **Average Health** — mean health score
- **Needs Attention** — plants that require care
- **Upcoming Care** — number of tasks today

Plus the "Your Collection" preview grid (real plants only). If the collection
is empty it shows a meaningful empty state and a **"+ Add plant"** CTA — no
demo plants.

---

## 4. Collection

Premium grid of plant cards. Each card shows: photo, name, species,
Health Score, status, last scan, and quick actions (open / scan / water /
edit / delete / archive).

- **Add Plant** — multi-step wizard: Step 1 Photo → Step 2 Name/species →
  Step 3 Additional info → Step 4 Save (AI identification via existing
  scanner, one `scan` usage).
- **Edit / Delete / Archive / Open** — existing, real Supabase-backed flows.
- **Scan** — routes to the AI Doctor with the plant pre-selected.
- **View history** — per-plant diagnostics timeline.

### Plant Detail

The detail view is the centre of information for a single plant:

- Header: photo, name, species, Health Score, status.
- Tabs: **Overview**, **Health**, **History**, **Care**, **Notes**.
- Actions: **AI Doctor**, **Add photo**, **Edit**, **Delete**.
- Health timeline: Scan → Health Score → symptoms → recommendations → date.

No data is invented — everything comes from the real `plant_scans` history.

---

## 5. AI Doctor (2.0)

Preserves the existing M16 pipeline (Gate + Stage 2 + server-side single
`scan` usage). No replacement with mock data; the real Gemini model is
extended for multi-photo input.

- Select a plant (optional context).
- Upload up to **5 photos**, with `drag / reorder`, `remove photo` and
  `preview`.
- Visual hint: *"Use different angles for a better analysis."* (general view,
  problem leaf, base, roots, back of leaf).
- Free-text problem description that is sent to the AI together with photos.
- Result card (premium, non-categorical phrasing):
  **AI Doctor** → status, Health Score, "What I see", possible causes,
  "What to do now", "What you reported", analysis confidence, and a
  disclaimer when the diagnosis cannot be visually confirmed.

### Follow-up consultation chat

Inside the result, a compact chat ("Continue consultation") lets the user ask
follow-up questions. The AI answers with context from: the current plant,
the uploaded photos, the previous analysis, and the user's description.

---

## 6. Community

`m17/Community` — premium UX shell. Backend is **not** wired yet.

- Top tabs: **For You**, **Following**, **Questions**, **Showcase**.
- CTA: **"+ Create post"** (staged composer with photo / text / Ask AI Doctor).
- **"Ask AI Doctor"** passes the draft/conversation context to the AI Doctor.
- Empty states per tab. **No fake users, posts, or messages are shown.**

Future backend: `community_posts`, `comments`, `likes`, `reports` types/services.

---

## 7. Marketplace

`m17/Marketplace` — premium UX shell. Real listing backend is **not** wired yet
so no real/fake products are shown.

- Search input + FilterSheet structure.
- Categories: Orchids, Pots, Substrate, Lighting, Fertilizers, Humidity,
  Tools, Care.
- Sections visualised: Featured, Popular, Near You, New.
- Reusable components prepared: `ProductCard`, `CategoryCard`, `SellerCard`,
  `ListingCard`, `MarketplaceSearch`, `FilterSheet` (in `m17/Marketplace`).
- **Empty state:** *"Marketplace is coming soon."*

Future backend: sellers, listings, orders, geo, reviews — then wire payment
(not on this stage).

---

## 8. Monetization / My Level & Support

`m17/Monetization` + `m17/SupportScreen`. Soft, FREE-FIRST approach — no
aggressive paywalls, no payment providers connected.

- Tiers (friendly, non-intrusive): **FREE**, **ORCHIA PRO**, **AI CREDITS**,
  **SELLER PRO**.
- **My Level**: Друг ORCHIA → Enthusiast → Orchid Lover → ORCHIA Supporter,
  showing current level, progress and unlocked bonuses.
- **Support ORCHIA**: optional voluntary support via **СБП (SBP) phone
  transfer** only — no QR, no card, no gateway, no stored bank details:
  - Phone: `8 913 883-06-59`
  - Recipient: Дмитрий Сергеевич
  - Bank: УРАЛСИБ
- **"Я поддержал ORCHIA"** button → thank-you message + bonus info.
- Bonuses for supporters: larger AI limit, up to 5 photos, extended history,
  more collection features, profile badge, extra follow-up consults, early access.
- Soft upgrade prompts: *"Unlock deeper AI insights"*, *"Track unlimited
  plants"*, *"Continue with Pro"*.

---

## 9. Advertising & Partnerships

`m17/AdvertisingScreen` — UI + service/type stub (no invented emails/APIs).
Channels: advertising, plant stores, nurseries, orchid-care brands, partnership,
other. CTA **"Связаться с ORCHIA"** opens a staged contact form.

---

## 10. Design System

Keeps the existing ORCHIA Liquid Glass premium system:

- deep dark background, soft glass surfaces, subtle orchid-purple, emerald
  accents, restrained glow, large plant photography, rounded cards, clear
  hierarchy, generous spacing.
- Not neon/cyberpunk — reads as a **premium botanical technology product**.

---

## 11. Empty States

Never show fake plants / messages / products / users. Every empty section has
a meaningful empty state:

| Screen | Empty copy |
| --- | --- |
| Collection | "Ваша коллекция ждёт первую орхидею." / "Your collection is empty" |
| AI Doctor | "Upload photos and tell me what concerns you." |
| Community | "Be the first to share your orchid journey." |
| Marketplace | "Marketplace is coming soon." |
| Notifications | friendly empty (nothing is simulated) |
| Knowledge | soon + Ask AI Doctor |

---

## 12. Responsive & Accessibility

- Desktop: sidebar + content.
- Tablet: collapsed sidebar.
- Mobile: fixed bottom navigation (Dashboard / Collection / AI Doctor FAB /
  Community / Settings).
- AI Doctor is mobile-first: photo upload, drag/reorder, chat all work on
  small screens; no horizontal overflow.
- Accessibility: visible focus, keyboard navigation, `aria-labels`, contrast,
  readable font sizes, touch targets ≥ 44px.

---

## 13. Localization

RU and EN remain the only languages. All new UI strings live in
`src/i18n/locales/ru.ts` and `src/i18n/locales/en.ts` (key namespaces
`m17.*`, `dash.*`, `marketplace.*`, `community.*`, `support.*`, `advert.*`,
`notif.*`, `settings.*`, `tier.*`, `monetize.*`). No hardcoded user-facing
text.

---

## 14. Scope changes (AI pipeline)

Additive and safe — the M16 scanner/Gate pipeline is preserved:

- `types.ts`: `ScanImageInput`, `DoctorPlantHandle`, `DoctorConsultContext`.
- `aiRouter.ts` / `geminiProvider.ts`: `scanOrchidWithGateMulti` (multi-photo,
  user description context, refined diagnostic prompt distinguishing visual
  findings from user-reported symptoms).
- `mockProvider.ts`: thin fallback only (used when the real Gemini pipeline
  fails) — never a replacement.

---

## 15. Future backend requirements

- `community`: posts, comments, likes, follows, reports, categories.
- `marketplace`: sellers, listings, categories, orders, geo, reviews.
- `support`: supporter tiers, bonus entitlements, SBP transfer record.
- `notifications`: in-app + push preferences.
- `advertising`: partner/contact intake endpoint.
- (Later) payments: connect only when backend exists — not on this stage.