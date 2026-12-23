# Phase 3 — Customer Order Tracking Design Document

> **The look described here (D5, direction A) is replaced by Otlob** ([ADR-0003](../../docs/adr/0003-adopt-otlob.md),
> [`DESIGN.md`](../../talabat-web/DESIGN.md)). The behaviour and business rules still stand.

| | |
|---|---|
| **Status** | **Accepted — 2026-12-03** |
| **Milestone / Phase** | M1 Order Lifecycle Spine → Phase 3 (Customer order tracking, frontend + two backend prerequisites) |
| **Roadmap** | Backend repo `ROADMAP.md` (`engakhattab/Talabat_API`), row 3. The Phase 3 row amendment, the plan table and Phase 9b are written there by `/to-tickets`, not by this document's PR. |
| **Builds on** | Backend `specs/011-order-lifecycle/design.md` (accepted): D1 (`Order` is an immutable purchase record), D7 (cancellation matrix, `409 ConcurrencyConflict`), D9 (derived *Customer Order Status*), D13 (*Reason Codes*), D14 (`advance-order`) |
| **Glossary** | Backend `CONTEXT.md`. Terms used here: *Customer Order Status*, *Order Fulfillment*, *Delivery Agent*, *Reason Code*, *Restaurant Owner* |
| **Governance** | Frontend constitution v1.1.0 today; T1 amends it to v2.0.0 (D1–D3) before any frontend code ticket |

## 1. Problem

Verified on `master` (`f492681`) against the backend contract on `main` (`1194227`):

- The customer can place an order but cannot follow it. The order details page (`order-confirmation.page`) shows a
  hard-coded "Order confirmed" chip; the order list shows no status. The backend now exposes `status`,
  `deliveryAgentAssigned`, `cancelledBy` and `reasonCode`, and `POST /api/me/orders/{orderId}/cancel`, but the
  committed `talabat-web/openapi/customer-api.json` and the generated client predate them.
- The customer cannot cancel an order, even while it is still `Placed`.
- Cart, order list and order details show a restaurant **id**, never its name: only `MenuResponse` carries
  `restaurantName`.
- No product has an image in the contract (`MenuProductDto` drops the `ImageUrl` the Domain and Application already
  carry) and every seeded restaurant and product `ImageUrl` is `null`.
- A live UI audit (2026-12-03) found: the floating cart button covers primary actions (Proceed to Checkout, Place Order,
  totals, Add address, mobile Add to cart) and sits above the address dialog; a refresh or deep link on a public page
  shows a signed-in customer as a guest (the session is only restored by `authGuard` on protected routes); no success
  moment after ordering; mixed currency formats; "1 items"; checkout opens scrolled down; the address dialog shows
  "required" errors on open; the mobile header wraps with no menu.
- The app is built on the generic "FoodDash" design foundation, which the owner has replaced with direction A
  ("Cairo evening market"). The constitution still mandates FoodDash, "exactly one commit per phase" (contradicting
  `ROADMAP.md` rule 5), points Quality Gate 5 at the stale `talabat-angular-plan-v2.md`, and has no learning-walkthrough
  rule.
- `Talabat.Identity`'s register page layout is broken (phone/age inputs unstyled, submit button inline), and the live
  gate journey passes through it.

This phase lets a customer **see where every order is and cancel it while it is still `Placed`**, on a design system the
rest of the platform will build on.

## 2. Decisions

### D1 — Constitution v2.0.0 replaces FoodDash with `talabat-web/DESIGN.md`  *(frontend ADR-0001)*

- MAJOR bump `1.1.0 → 2.0.0`: a principle is redefined and a design system removed, which is the constitution's own
  definition of MAJOR.
- Principle VIII is renamed domain-neutral ("Design System, Accessibility & UI Boundaries"). Its accessibility rules
  stay unchanged (320/768/1280px, 200% zoom, 42px customer / 56px delivery touch targets, logical properties). Tokens and
  fonts move out of the constitution into **`talabat-web/DESIGN.md`**, the single design reference.
- The amendment removes `fooddash-DESIGN.md` explicitly; `fooddash-DESIGN.md` and `genesis-DESIGN.md` are deleted from
  the repo in the same commit (git keeps their history).
- Decision record: `docs/adr/0001-replace-fooddash-with-direction-a.md`. It states that it is the **frontend's** ADR log
  (the backend's ADR-0001 is a different decision) and links the direction A decision.

Rejected: a MINOR bump (violates the versioning policy); keeping FoodDash and reskinning it (keeps the generic
template the owner rejected); reviving `genesis-DESIGN.md`; tokens inside the constitution (every colour change would
need an amendment); keeping the old design files "for reference" (a second reference an agent could follow).

### D2 — Git discipline follows `ROADMAP.md` rule 5; merge commits everywhere

- Principle X drops "exactly one commit per phase" and points at `ROADMAP.md` working rule 5: integration branch
  `feature/phase-3-customer-tracking` off `master`, one branch and PR per ticket into it, one final PR into `master` when
  the gate passes.
- **Every** PR merges with a merge commit, never squash: ticket PRs into the integration branch (where the red commits
  are made) and the final PR into `master`. The red commit is the proof that the test came first.
- Kept: clean baseline, contract regeneration in its own commit, Conventional Commits, tests never weakened.
- Stale references fixed in the same amendment: Quality Gate 5 points at `ROADMAP.md`; `CLAUDE.md` and `AGENTS.md` say
  "Current position: see ROADMAP.md (kept up to date there only)" and carry no phase number.

Rejected: keeping one commit per phase (hides test-first, contradicts rule 5); squash merges (erase the red commits);
merge commits only on the final PR.

### D3 — Learning walkthrough per ticket, adopted from the backend

- `docs/learning/README.md` is an adapted copy (not a link) of the backend rule, so an agent working here finds it
  without opening the other repo. File per ticket: `docs/learning/T<n>-technical-walkthrough.md`, its own
  `docs(learning): ...` commit, linked in the PR body, English, `CONTEXT.md` terms.
- Section 2 is adapted to the frontend flow: route → guard → page → store (signals / `resource`) → generated `api-*`
  service → interceptors → backend, and back: `AppError` → the four view states (loading, error, empty/not-found, data).
- Section 4 focuses on frontend concerns: polling and cleanup, zoneless change detection, accessibility, RTL/logical
  properties.
- Added to the constitution as a quality gate ("a ticket is not done without its walkthrough") and as one line in
  `CLAUDE.md` / `AGENTS.md`. The existing per-phase learning guides under `docs/` stay as history.
- Docs-only tickets (T1) ship a short walkthrough: sections 1 and 3.

Rejected: linking the backend README (an agent here would not follow it); per-phase guides (too coarse to teach a
ticket).

### D4 — Governance lands first, as a docs-only ticket (T1)

No frontend code ticket runs under the old constitution ("one commit per phase", no walkthrough). T1 carries D1–D3 and
nothing else.

Rejected: folding the amendment into the design-system ticket (T2 and T3 would have been built under v1.1.0).

### D5 — Direction A ("Cairo evening market") in `talabat-web/DESIGN.md`

- Structure from common delivery-app patterns: search and location at top, category chips, horizontal rails, delivery
  info on cards. Restraint: warm cream canvas `#F6EFE4`, ink `#2A1B14`, **one** action colour — hibiscus `#8E1B3A`;
  support tones clay `#C8553D`, saffron `#E9B44C`, sand `#EADFCF`, muted text `#8A7A6E`, open/green `#3D7A57`.
- Type: **Fraunces** (display/headings, 400–500) + **Readex Pro** (UI/body). **Latin subsets only** in Phase 3.
- Banned: Poppins, DM Sans, `#DC2626` red, heavy shadows, gradients.
- `DESIGN.md` defines tokens, type scale, spacing, components and do/don't, expressed as Tailwind v4 `@theme` tokens.
- **RTL-ready rules** (D11): logical properties only, no fixed `left`/`right`, directional icons (arrows, chevrons, the
  status stepper) flip with `:dir(rtl)`.
- Shell: header with a mobile menu (no wrapping); the floating cart button **never** covers a primary action, totals,
  or a dialog.
- T3 must prove the out-of-scope screens (profile, addresses, onboarding, …) still render correctly on the new tokens:
  no removed token breaks them (screenshot check).
- `ROADMAP.md` will state that Phases 5, 7 and 9 build on `talabat-web/DESIGN.md` from day one, so Phase 9b unifies
  and polishes rather than redesigns.

Rejected: keeping FoodDash (see D1); loading the Readex Pro Arabic subset now (extra weight on every visit, unused
until i18n).

### D6 — Images: CC0 photos stored and served by the backend (B1)

- `MenuProductDto` gains `imageUrl` (the Application model `MenuProduct` already has it; only the API DTO drops it).
- Every seeded restaurant and product gets a photo, in `CatalogSeedData` and the E2E provisioner (which today forces
  `ImageUrl = null`).
- **CC0 / Public Domain only** (Wikimedia Commons, Openverse filtered to CC0): no attribution in the UI, safe in a public
  repo. Files are committed to the backend, resized to WebP (~800px wide, < 150 KB), served as static files by the
  Customer API, and listed in `IMAGE-CREDITS.md` (file, source URL, licence). No hotlinking.
- `imageUrl` in the contract is **absolute**, built by the backend from its configured public origin; the frontend never
  builds image URLs.
- When `imageUrl` is `null`, the frontend shows a neutral placeholder in the sand token, with no icon.
- If good CC0 food photos cannot be found, B1 **stops and asks the owner** before accepting weak photos.

Rejected: Unsplash / Pexels licences (not CC; restrict redistribution or compiling a similar service); hotlinking (link
rot, third-party tracking); chart-icon placeholders; frontend-side image assets mapped by id (frontend would own catalog
data).

### D7 — `restaurantName`: snapshot on `Order`, live on the cart (B1)

- `Order` stores `RestaurantName` as a **snapshot at checkout** (aggregate field + migration), consistent with backend
  D1: the order already snapshots item names, prices and the delivery address. `OrderSummaryDto` and
  `OrderDetailResponse` read the snapshot.
- `CartResponse` takes the name **live** from the catalog (a cart is not a purchase record).
- Migration without backfill: the local `talabat` database is dropped and recreated, as in Phase 2 (pre-production).

Rejected: client-side lookup from the catalog (paged list, N+1 requests on the order list, removed restaurants become
"unknown", and the backend owns read models); live join for orders (mixes old item names with the current restaurant
name, contradicting D1; an inner join hides orders of removed restaurants).

### D8 — One backend contract change, one regeneration

- B1 is the **first** ticket of Phase 3 and carries **every** Phase 3 contract change (D6, D7). Red/green are separate
  for the images slice and the `restaurantName` slice; the contract regeneration is **one** commit at the end.
- T2 then copies the contract (`npm run api:copy`, byte-identical, LF) and regenerates the client once, in its own
  commit, plus only the fixes the regenerated types force.

Rejected: one backend ticket per contract change (two copies and two regenerations); copying the current contract first
and again after B1.

### D9 — Register page layout fix (B2)

- B2 fixes `Talabat.Identity`'s register layout with the **existing** Identity style (all inputs styled alike,
  full-width submit). No direction A restyle.
- B2 is a Phase 3 backend ticket because the live gate journey passes through registration. It is ordered after B1,
  with **no** blocking link (it does not depend on B1).
- Identity stays the only place for login/register (constitution: no app-owned login/register UI).

Rejected: restyling Identity to direction A now (do it once, after `DESIGN.md` is proven on real screens — Phase 9b);
leaving the bug outside Phase 3 (the gate journey would cross a broken page).

### D10 — Phase 3 polish scope; the rest goes to Phase 9b

- **Inside Phase 3:** the shell (T3); restaurants and menu with photos (T5); orders (T6, T7); cart and checkout polish
  (T8); session restore on public pages (T4).
- **Outside (Phase "9b — UI/UX polish (all apps)", after Phase 9, before Phase 10):** profile/addresses management
  (except the address dialog used at checkout), onboarding, empty/error states on untouched screens, Identity restyle,
  i18n/RTL (or its own phase), micro-interactions and animations.

Rejected: restyling every customer screen in Phase 3 (delays order tracking); a polish phase right after Phase 3 (delays
the Delivery app for no reason); renumbering Phases 10–14 (referenced by many documents).

### D11 — Arabic / RTL deferred; RTL-ready now

- i18n is out of scope; the Scope Guard is **not** amended now. It is amended at the start of the phase that does i18n.
- `DESIGN.md` carries the RTL-ready rules (D5). The gate includes an RTL smoke screenshot (`dir="rtl"`, no
  translation) of every screen Phase 3 touches.

Rejected: i18n now (string extraction, locale switching, Arabic currency/date formats and RTL QA are a phase of their
own).

### D12 — Session restored on public pages after a refresh (T4)

Goal: a refresh or deep link on a public page (restaurants, menu) shows a signed-in customer as signed in, without
forcing a redirect to Identity. A customer with no Identity session stays a guest with no error shown.

With tokens in memory only, a restore without a redirect needs a **silent sign-in** (hidden iframe, `prompt=none`).
That depends on the Identity session cookie being sent in a third-party context, and `http://localhost:4200` and
`https://localhost:7237` are **cross-site** (different scheme), so the browser may block it (risk R1, §9).

- **T4 starts with a spike** (a throwaway `/prototype` on a `prototype/silent-restore` branch) that proves silent
  restore works in Chrome with the current settings (scheme, ports, cookie `SameSite`, Identity's iframe/CSP headers).
  The spike changes no backend setting.
- **If the spike passes**, T4 initialises the auth store at app start (not only in `authGuard`) and restores silently;
  the seams are settled at T4's `/tdd` review.
- **If the spike fails, T4 stops and asks the owner** to choose one of:
  - **(a)** one silent **top-level** redirect to Identity (`prompt=none`) when the app opens, returning to the same URL;
    first-party cookie, so no third-party block; costs a visible round-trip on every app load.
  - **(b)** refresh token in `sessionStorage`; restores without any redirect, but **requires a constitution amendment**
    (tokens in memory only) and its own decision record (XSS exposure of a long-lived token).
  - **(c)** accept the guest header on public pages until the customer opens a protected page (today's behaviour,
    documented as known); T4's tests then cover only that no error is shown and the protected route restores.

Rejected: persisting tokens to storage without an amendment (constitution: tokens in memory only); restoring only when
the customer clicks "Sign in" (the reported bug); changing Identity's scheme or cookie policy inside Phase 3 (backend,
not a Phase 3 contract change).

### D13 — Polling (no real-time)

- **Order details:** polls every **10 s** (`orderStatusPollMs: 10000` in `config.json`).
- **Order list:** polls every **20 s** (`orderListPollMs: 20000`), one request for the current page, **only while the
  page holds at least one non-terminal order**. The refresh button stays.
- Both stop when every shown order is terminal (`Delivered`, `Rejected`, `Cancelled`, `DeliveryFailed`), when the tab is
  hidden (`document.visibilityState`; on return: fetch immediately, then resume), and on destroy (`DestroyRef`).
- A failed poll **keeps the shown data**, shows a small "couldn't refresh" notice, and backs off 10 → 20 → 40 → 60 s max
  (list: 20 → 40 → 60 s); success resets the interval. `NotFound` / `Unauthorized` go through the normal `AppErrorCode`
  handling and stop polling.
- Implemented with signals / `resource` + `reload()` on a timer. No `BehaviorSubject`. Intervals come from runtime
  config, never hard-coded.

Rejected: SignalR / push (Scope Guard; Phase 11 with the outbox); polling the list unconditionally; clearing data on a
failed poll.

### D14 — Status timeline

The contract exposes the **current** status only, with no per-step history or timestamps, so the timeline is a position
on a path, not an event log.

- **Order details, normal path:** vertical stepper (`<ol>`): Placed → Accepted → Preparing → Ready for pickup → On the
  way → Delivered. Steps before the current one are done, the current one has `aria-current="step"`, later ones are
  pending. **No timestamps**, except the order's `placedAt` beside "Placed". `Preparing` (optional in the backend) shows
  as done once the order is past it. **`Delivered` is terminal:** its own step shows as done too and keeps
  `aria-current="step"` (G16).
- `deliveryAgentAssigned = true` shows "Delivery Agent assigned" under the current step, never on a `Delivered` order (G16).
- **`Rejected` / `Cancelled`:** no stepper (the step where it stopped is unknown: a restaurant may cancel after
  acceptance). A card shows the status, who cancelled — `Customer` → "You cancelled this order", `Restaurant` → "The
  restaurant", `Admin` → "Talabat", `System` → "Cancelled automatically" — and the *Reason Code* as a customer sentence.
- **`DeliveryFailed`:** the stepper up to On the way, then a failure marker and the reason.
- **Order list:** `StatusChip` + a 6-dot progress for the normal path.
- **Reason codes:** a frontend map from every `FulfillmentReasonCode` value to customer copy; an unknown code renders
  "Other reason" (lists grow additively in Phase 7).
- **Announcements:** `aria-live="polite"` announces only a **change** of status ("Your order is now On the way"), never
  the first load or a poll that returns the same status.
- Directional parts follow the RTL-ready rules.

Rejected: inventing step timestamps; a stepper for `Rejected`/`Cancelled`; a full stepper on the list; announcing every
poll.

### D15 — Customer cancel while `Placed`

- "Cancel order" button on **order details only**, secondary/destructive style, shown only while `status = Placed`
  (UI gating; the backend decides).
- Dialog (`DialogService` + Signal Forms): optional reason radio — "Prefer not to say" (default, sends
  `reasonCode: null`), `ChangedMind`, `OrderedByMistake`, `Other`. `Other` requires a note (max 500, live counter
  0/500). No validation message on open. Buttons "Keep order" (default focus) and "Cancel order". Copy: "You can cancel
  until the restaurant accepts your order."
- Polling keeps running while the dialog is open; if the status leaves `Placed`, the dialog says "The restaurant already
  accepted your order — it can't be cancelled now" and disables confirm.
- Submitting disables the button with a spinner (no double submit). **Success:** close, refetch immediately, show the
  Cancelled card; polling stops (terminal).
- **`OrderNoLongerCancellable` and `ConcurrencyConflict`** (both 409; the second is the RowVersion race with accept,
  backend D7): refetch, and the new status decides — still `Placed` → the customer may retry; accepted → the "already
  accepted" message. Any other error: generic message inside the dialog, dialog stays open.
- `AppErrorCode` gains `OrderNoLongerCancellable` and `ConcurrencyConflict` in T7, and `OrderNotFound` in T6 (the
  `errorCode` values the backend already emits).

Rejected: cancel on the list; a generic "Are you sure?"; a new code for "Prefer not to say"; pausing polling while the
dialog is open.

### D16 — Order details page replaces the confirmation page

The `:orderId` route renders an **order details** page (status, timeline, cancel, restaurant name, items, address,
total). The post-checkout success moment (T8) leads to it. The hard-coded "Order confirmed" chip is removed; "Cash on
Delivery" stays as static copy (no payment model in the backend).

## 3. B1 contract changes (Customer API)

All additions; no field is removed or renamed.

| DTO | Field | Type | Required | Nullable | Source |
|---|---|---|---|---|---|
| `MenuProductDto` | `imageUrl` | `string` (absolute URI) | yes | **yes** | `Product.ImageUrl`, made absolute by the API |
| `RestaurantSummaryDto` | `imageUrl` | `string` (absolute URI) | yes (exists) | yes (exists) | now seeded; made absolute by the API |
| `CartResponse` | `restaurantName` | `string` | yes | **yes** (an empty cart has `restaurantId: null`) | live from `Restaurant.Name` |
| `OrderSummaryDto` | `restaurantName` | `string` | yes | no | `Order.RestaurantName` snapshot |
| `OrderDetailResponse` | `restaurantName` | `string` | yes | no | `Order.RestaurantName` snapshot |

**Domain:** `Order` gains `RestaurantName` (required, trimmed, max length equal to `Restaurant.Name`'s), set once by the
checkout use case from the restaurant being checked out; no setter after creation.

**Migrations** (each applied on an empty database; no backfill; local `talabat` dropped and recreated):
- `AddOrderRestaurantNameSnapshot`: `Orders.RestaurantName nvarchar(<Restaurant.Name max>) NOT NULL`.
- `SeedCatalogImages`: updates the `HasData` seed `ImageUrl` values. The database stores a **relative** path
  (`/images/catalog/...`); the API composes the absolute URL from configuration.

**Static files:** Customer API serves `/images/catalog/**`; `IMAGE-CREDITS.md` lists every file.

**Committed contract:** `src/Talabat/Talabat.API/openapi/customer-api.json` regenerated once, in its own commit;
parity test green.

## 4. Test catalogue — written FIRST (red → green)

Names are binding. Each group is committed failing before its production code. Backend tests use xUnit in the existing
projects; frontend tests use Vitest via `@angular/build:unit-test`.

**Seams.** Backend: the existing domain, handler, infrastructure and `WebApplicationFactory` endpoint seams. Frontend:
the **page component with the generated `*ApiService` stubbed** (prior art: `orders.page.spec.ts`,
`order-confirmation.page.spec.ts`), using Vitest fake timers for polling; a store or component is tested on its own only
where named below. Seams are confirmed per ticket at its `/tdd` review.

### B1 — Backend (images + `restaurantName`)

Images slice:
1. `Menu_product_exposes_absolute_image_url_when_set` (Customer API, `CatalogEndpointTests`)
2. `Menu_product_image_url_is_null_when_product_has_no_image`
3. `Restaurant_summary_image_url_is_absolute`
4. `Every_seeded_restaurant_and_product_has_an_image_that_exists_on_disk`
5. `Every_catalog_image_is_listed_in_image_credits`
6. `Catalog_image_is_served_as_static_file`
7. `Provisioned_e2e_catalog_has_images`

Restaurant name slice:
8. `Order_requires_a_restaurant_name` / `Order_restaurant_name_is_trimmed` (Domain)
9. `Checkout_snapshots_the_restaurant_name_on_the_order` (Application)
10. `Order_list_and_details_return_the_snapshot_name_after_the_restaurant_is_renamed` (Customer API)
11. `Cart_returns_live_restaurant_name` / `Empty_cart_restaurant_name_is_null`
12. `Order_restaurant_name_round_trips` / `Add_order_restaurant_name_snapshot_migration_applies_on_an_empty_database`
    (Infrastructure, SQL Server)

Contract:
13. `OpenApiDocumentQualityTests` parity: committed `customer-api.json` matches the running API (existing test,
    regenerated contract).

### B2 — Backend (register layout)

14. `Register_page_renders_every_input_with_the_shared_input_style` (`RegisterPageTests`)
15. `Register_page_submit_button_is_full_width_and_on_its_own_row`

### T1 — Docs only

No tests (docs-only); short walkthrough (sections 1 and 3).

### T2 — Contract copy + regeneration

16. `npm run api:verify` passes (the copied contract is byte-identical and LF).
17. Existing specs compile and pass against the regenerated types; fixtures gain the new required fields
    (`status`, `deliveryAgentAssigned`, `restaurantName`, …) — **fixture updates only, no assertion weakened**.

### T3 — Design system + shell (Vitest)

18. `header shows a menu button below 768px and the full navigation at 768px and above` (`header.component.spec.ts`)
19. `mobile menu opens, traps focus, and closes on Escape and on navigation`
20. `cart entry bar is hidden on cart and checkout routes and while a dialog is open` (`cart-entry-bar.component.spec.ts`)
21. `customer shell reserves bottom space equal to the cart entry bar so no action is covered`
    (`customer-shell.component.spec.ts`)
22. `design tokens: no FoodDash token, Poppins or DM Sans reference remains in any stylesheet` (a source scan test)
23. Out-of-scope screens screenshot check (profile, addresses, onboarding) at 320/768/1280: manual, attached to the PR.

### T4 — Session restore (Vitest)

**First:** the silent-restore spike (D12) — a manual check in Chrome, result recorded in the T4 PR. Tests 24–27 are
binding **only if the spike passes**; if it fails, the owner picks D12 (a), (b) or (c) and T4's tests are re-named for
that option before any code.

24. `public route after refresh shows the signed-in header when an Identity session exists` (shell)
25. `public route stays a guest without error when no Identity session exists`
26. `auth store initializes once even when a guard also initializes it` (`auth.store.spec.ts`)
27. `session restore never redirects to Identity from a public route`

### T5 — Restaurants and menu (Vitest)

28. `restaurant card renders the restaurant image with an empty alt and the name as the heading`
    (`restaurant-card.component.spec.ts`)
29. `restaurant card renders the sand placeholder without an icon when imageUrl is null`
30. `menu product card renders the product image, or the placeholder when imageUrl is null`
    (`menu-product-card.component.spec.ts`)
31. `menu product card add-to-cart action is a 42px target and never covered by the cart entry bar`

### T6 — Orders: status, timeline, polling (Vitest)

Order list (`orders.page.spec.ts`):
32. `order card shows the restaurant name, status chip and progress dots`
33. `list polls the current page every orderListPollMs while a non-terminal order is shown`
34. `list does not poll when every shown order is terminal`
35. `list pauses while the tab is hidden and fetches immediately when it is visible again`
36. `failed list poll keeps the orders, shows the refresh notice and backs off to 60s`
37. `refresh button refetches the current page`

Order details (`order-details.page.spec.ts`):
38. `details renders the stepper with done, current (aria-current=step) and pending steps for each normal status`
39. `Preparing shows as done once the order is ReadyForPickup or later`
40. `placedAt is shown beside Placed and no other step has a time`
41. `Delivery Agent assigned shows under the current step when deliveryAgentAssigned is true`
42. `Rejected and Cancelled render the card with who cancelled and the reason, and no stepper`
43. `cancelledBy System renders "Cancelled automatically"`
44. `DeliveryFailed renders the stepper up to On the way plus the failure marker and reason`
45. `every FulfillmentReasonCode has customer copy; an unknown code renders "Other reason"`
46. `details polls every orderStatusPollMs and stops at a terminal status`
47. `details pauses while the tab is hidden and stops on destroy`
48. `failed details poll keeps the order and backs off 10, 20, 40, 60s; success resets to 10s`
49. `OrderNotFound renders not-found and stops polling`; `problem details errorCode OrderNotFound maps to AppErrorCode`
    (`problem-details.interceptor.spec.ts`)
50. `aria-live announces a status change, not the first load nor an unchanged poll`
51. `no hard-coded "Order confirmed" chip remains` (retires the chip assertion in `order-confirmation.page.spec.ts` per D16)

Config (`provide-app-config.spec.ts`):
52. `orderStatusPollMs and orderListPollMs are required positive integers in runtime config`

### T7 — Cancel (Vitest)

53. `Cancel order button shows only while status is Placed`
54. `dialog opens with Prefer not to say selected, Keep order focused and no validation message`
55. `Prefer not to say sends reasonCode null`
56. `Other requires a note, counts to 500 and blocks submit above 500`
57. `confirm is disabled with a spinner while submitting (no double submit)`
58. `success closes the dialog, refetches and shows the Cancelled card`
59. `OrderNoLongerCancellable refetches and shows already accepted when the order left Placed`
60. `ConcurrencyConflict refetches; still Placed allows retry, accepted shows already accepted`
61. `a poll that moves the order out of Placed while the dialog is open disables confirm with the already accepted message`
62. `any other error keeps the dialog open with a generic message`
63. `problem details errorCode OrderNoLongerCancellable and ConcurrencyConflict map to AppErrorCode`
    (`problem-details.interceptor.spec.ts`)

### T8 — Cart and checkout polish (Vitest)

64. `cart shows the restaurant name from the cart response`
65. `item count reads "1 item" and "2 items"` (cart, checkout and order list)
66. `every money value uses the Money pipe in one format` (cart, checkout, orders)
67. `checkout opens scrolled to the top`
68. `address dialog shows no required error on open, only after touch or submit`
69. `placing an order shows the success moment and links to the order details`

### Gate checks

70. `npx ng test` for `customer` and every library target — all green.
71. `npm run api:verify` — green.
72. `npm run build:customer:production` (bundle audit included) — green.
73. Live journey against the local stack: register (B2 page) → sign in → menu with photos → cart → checkout → order
    details shows `Placed` → customer cancel (one order) → for another order `advance-order` through `Accepted`,
    `Preparing`, `ReadyForPickup`, `PickedUp`/`OutForDelivery`, `Delivered`, each seen by polling → `Rejected` and an
    Admin `Cancelled` via the Admin API → `DeliveryFailed` via the Delivery API. Screenshots of every status.
74. RTL smoke screenshot (`dir="rtl"`) of every screen Phase 3 touched.
75. Refresh on a public page while signed in shows the signed-in header.

### 4.1 Existing tests rewritten by this design

| Existing test | Encodes | Replaced by |
|---|---|---|
| `order-confirmation.page.spec.ts` "Order confirmed" chip assertion | hard-coded confirmation status (pre-Phase 2) | 38–42, 51 |
| `order-confirmation.page.spec.ts` (rest) | confirmation page | moved to `order-details.page.spec.ts` unchanged in intent (D16) |
| `orders.page.spec.ts` fixtures without `status` / `restaurantName` | pre-Phase 2 contract | same tests, fixtures completed in T2 (17) |

## 5. Tickets

| Ticket | Repo | Slice | Blocked by |
|---|---|---|---|
| **B1** | backend | Images (`MenuProductDto.imageUrl`, CC0 photos, seed + provisioner, static files, `IMAGE-CREDITS.md`) and `restaurantName` (snapshot on `Order` + migration, live on the cart); one contract regeneration | — |
| **B2** | backend | `fix(identity)`: register page layout with the existing style | — (ordered after B1) |
| **T1** | frontend | Governance: constitution 2.0.0, ADR-0001, `docs/learning/README.md`, stale refs in `CLAUDE.md`/`AGENTS.md` (docs only) | — |
| **T2** | frontend | `npm run api:copy` + regeneration (own commit) + fixes the new types force | B1, T1 |
| **T3** | frontend | `talabat-web/DESIGN.md`, tokens and fonts, shell (mobile menu, cart button never covers actions), out-of-scope screenshot check | T2 |
| **T4** | frontend | Session restore on public pages | T3 |
| **T5** | frontend | Restaurants and menu in direction A with photos | T3 |
| **T6** | frontend | Orders: real status, restaurant name, stepper/cards/chip, polling | T3 |
| **T7** | frontend | Customer cancel + reason codes + race/409 handling | T6 |
| **T8** | frontend | Cart/checkout polish: success moment, restaurant name, currency, "1 item", scroll, dialog errors | T3 |
| **Gate** | — | §4 gate checks 70–75 | T4–T8 |

Work order (strictly sequential): **B1 → B2 → T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → Gate.**

Git: B1 and B2 each branch off backend `main`, one PR each, merge commit. T1–T8 each branch off and PR into
`feature/phase-3-customer-tracking` (frontend), merge commit; one final PR into `master` after the gate. `ROADMAP.md`
(backend repo) is updated in a small PR by `/to-tickets`: amended Phase 3 row (B1, B2, design system), plan table,
Phase 9b, and the note that Phases 5/7/9 build on `talabat-web/DESIGN.md`.

## 6. Out of scope (recorded so they are not silently dropped)

| Item | Where it goes |
|---|---|
| Profile/addresses management restyle (except the checkout address dialog), onboarding restyle, empty/error states on untouched screens, micro-interactions and animations | Phase 9b — UI/UX polish (all apps) |
| `Talabat.Identity` login/register restyle to direction A | Phase 9b |
| Internationalisation, Arabic copy, RTL QA, Readex Pro Arabic subset, Scope Guard amendment for i18n | Phase 9b or its own phase |
| Real-time status (SignalR / push) | Phase 11, with the transactional outbox |
| Per-step status timestamps / status history | Not in the contract; revisit with the M4 audit log |
| Restaurant name changes by owners (snapshot already protects orders) | Phase 6/7 catalog editing |
| Payment model ("Cash on Delivery" stays static copy) | M7 |
| Preparation-time estimate / ETA / map | M7 |

## 7. Owner decisions (grilling, 2026-12-03)

| # | Question | Answer |
|---|---|---|
| G1 | How to replace FoodDash in the constitution? | **MAJOR 2.0.0**; frontend ADR-0001 (marked as the frontend log, links direction A); Principle VIII domain-neutral, points at `talabat-web/DESIGN.md`; amendment removes `fooddash-DESIGN.md` explicitly |
| G2 | Old design files? | **Delete** `fooddash-DESIGN.md` and `genesis-DESIGN.md` |
| G3 | "One commit per phase" vs `ROADMAP.md` rule 5? | **Principle X points at rule 5**; **merge commits on every PR** (ticket and final); stale refs fixed; `CLAUDE.md`/`AGENTS.md` point at `ROADMAP.md` with no phase number |
| G4 | Adopt the learning-walkthrough rule? | **Yes**, adapted copy in `docs/learning/README.md`, quality gate in the constitution |
| G5 | Images? | **B1 backend ticket first**, CC0 only, stored in the backend with `IMAGE-CREDITS.md`, absolute `imageUrl`, sand placeholder; **ask before accepting weak photos** |
| G6 | Contract changes in Phase 3? | **All in B1, one regeneration**; B1 before T2 (contract copy) |
| G7 | Restaurant name? | **Backend contract**; `Order.RestaurantName` **snapshot** at checkout (+ migration); cart **live** |
| G8 | Arabic/RTL? | **Later**; RTL-ready rules in `DESIGN.md`; RTL smoke screenshot in the gate; **no Arabic font subset now** |
| G9 | Identity pages? | **B2** layout fix in Phase 3 with the existing style (gate journey needs it); direction A restyle in **9b** |
| G10 | Polish scope? | **Only screens Phase 3 touches**; rest in **Phase 9b** after Phase 9; T3 screenshot-checks out-of-scope screens; Phases 5/7/9 build on `DESIGN.md` |
| G11 | Polling? | Details **10 s**, list **20 s** only with a non-terminal order; stop on terminal/hidden/destroy; backoff to 60 s keeping data; intervals in `config.json` |
| G12 | Timeline? | Stepper without timestamps (except `placedAt` on Placed); card for Rejected/Cancelled; partial for DeliveryFailed; chip + dots on the list; "Other reason" fallback; `aria-live` on change only; `System` → "Cancelled automatically" |
| G13 | Cancel UX? | Details only, while `Placed`; optional reason (`null` for "Prefer not to say"), `Other` needs a note ≤ 500; `OrderNoLongerCancellable` and `ConcurrencyConflict` → refetch, the new status decides |
| G14 | Ticket cut? | **B1, B2, T1 (governance, docs only), T2 contract, T3 design system, T4–T8**, blocked-by as §5; B2 has no blocking link |
| G16 | How does a `Delivered` order look in the stepper? (Phase 3 gate finding G5, 2026-12-09) | Every step done, including Delivered, which keeps `aria-current="step"`; no "Delivery Agent assigned" line on a delivered order |
| G15 | Silent restore across `http://localhost:4200` ↔ `https://localhost:7237`? (spec review) | **T4 starts with a spike**; on failure stop and ask: (a) top-level silent redirect, (b) refresh token in `sessionStorage` + amendment, (c) guest header until a protected page |

## 8. Phase 3 completion gate

- [x] Owner accepts this document (status → *Accepted*).
- [ ] B1 and B2 merged into backend `main`; Customer contract committed and parity-tested.
- [ ] T1–T8 merged into `feature/phase-3-customer-tracking`, each with its walkthrough.
- [ ] §4 tests written first and green; gate checks 70–75 pass, with screenshots of every *Customer Order Status* and the
      RTL smoke screenshots attached to the final PR.
- [ ] Final PR into `master` merged with a merge commit; `ROADMAP.md` marks Phase 3 complete and Phase 4 next.

## 9. Risks and further notes

| # | Risk | Impact | Mitigation |
|---|---|---|---|
| R1 | Silent sign-in (iframe, `prompt=none`) needs the Identity cookie in a third-party context; `http://localhost:4200` and `https://localhost:7237` are cross-site (scheme differs), so Chrome may block the cookie | D12 cannot restore the session without a redirect; gate check 75 cannot pass as written | T4 starts with a spike; on failure the owner picks D12 (a), (b) or (c), and gate check 75 is re-worded to the chosen behaviour |
| R2 | Good CC0 food photos may be scarce | Weak photos undermine direction A | B1 stops and asks the owner before accepting weak photos (D6) |
