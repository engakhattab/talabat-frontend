# Phase 7 — Restaurant Owner App Design Document

| | |
|---|---|
| **Status** | **Accepted — 2026-12-28** (owner grilling Q1–Q20; boards 38, 39 and 45 approved the same day) |
| **Phase** | M3 Restaurant Owner → Phase 7 (frontend only) |
| **Roadmap** | [`ROADMAP.md`, Phase 7 plan](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md#phase-7-plan) |
| **Boards** | [30](../../docs/design/otlob-2026-12/30-owner-kitchen-counter.webp) to [34](../../docs/design/otlob-2026-12/34-owner-states.webp), [38](../../docs/design/otlob-2026-12/38-owner-phone-and-upright-tablet.webp), [39](../../docs/design/otlob-2026-12/39-owner-dishes-past-orders-and-windows.webp) and [45](../../docs/design/otlob-2026-12/45-owner-at-the-door.webp). Boards 35 to 37 are later phases |
| **Builds on** | Backend [`specs/013-restaurant-owner-api/design.md`](https://github.com/engakhattab/Talabat_API/blob/main/specs/013-restaurant-owner-api/design.md); [`DESIGN.md`](../../talabat-web/DESIGN.md) §8.2; [ADR-0004](../../docs/adr/0004-owner-app-foundations.md) |
| **Glossary** | Backend `CONTEXT.md`. Terms used here: *Restaurant Owner*, *Order Fulfillment*, *Acceptance*, *Rejection*, *Cancellation*, *Acceptance Deadline*, *Hand-over*, *Listed*, *Opening Hours*, *Paused*, *Open*, *Unavailable*, *Removed*, *Reason Code*. No new terms |
| **Governance** | Frontend constitution v3.1.0 (Scope Guard amended by ticket T0) |

## Problem Statement

A Restaurant Owner has no app. Phase 6 gave them an API, but the only way to use it is Swagger, so an Admin still answers
every order. An owner can't see an order arrive, say that a dish ran out, or stop orders when the kitchen is full.

A kitchen is also a hard place for an app. It is loud, hands are wet, and nobody looks at the tablet all the time. An
order that arrives silently is a lost order.

## Solution

A third Angular app, `owner`, on port 4500, for a tablet beside the stove and for the owner's phone. The board shows the
restaurant's active orders in three columns, each ticket with one next step. A new order rings, and a bar on every page
says how long is left to answer. The owner also runs the menu, the *Opening Hours* and the pause, and can look up past
orders.

It uses today's Owner API with no backend change. The app is in English and ready for right-to-left; Arabic comes in
Phase 9b.

## User Stories

### Signing in and choosing a kitchen

1. As a Restaurant Owner, I want to sign in with my platform account, so that I don't need a second one.
2. As a Restaurant Owner with one restaurant, I want to land on its orders, so that I start working at once.
3. As a Restaurant Owner with several restaurants, I want to choose which one this device is for, so that each kitchen has
   its own tablet.
4. As a Restaurant Owner, I want the device to remember that choice, so that I don't choose every morning.
5. As a person without a restaurant, I want to be told so and be able to sign out, so that I know whom to ask.
6. As a Restaurant Owner of a restaurant that isn't *Listed*, I want to prepare its menu and hours, so that it is ready.

### Orders

7. As a cook, I want new orders at the end of the New column, so that nothing moves under my finger.
8. As a cook, I want to hear a new order from across the kitchen, so that I don't have to watch the screen.
9. As a cook, I want to see the time left to answer, so that I answer the oldest first.
10. As a cook, I want a late order to stand out in red, so that I see there is a problem with it.
11. As a cook, I want one next step per ticket, so that I can't press the wrong one.
12. As a cook, I want to say that food needing no cooking is ready, so that I don't press two buttons for a drink.
13. As a cook, I want to see whether the Delivery Agent has arrived, so that I finish their order first.
14. As a Restaurant Owner, I want to reject an order with a reason, so that the customer learns why.
15. As a Restaurant Owner, I want to cancel an order I accepted when the kitchen can't finish it, so that it ends properly.
16. As a Restaurant Owner, I want to turn off the dish that ran out right after rejecting, so that nobody orders it next.
17. As a cook, I want to be told when a customer cancelled just before I tapped, so that I don't cook it.

### Menu

18. As a cook, I want one switch per dish, so that I can turn it off in one tap.
19. As a cook, I want ten seconds to undo, so that a wrong tap costs nothing.
20. As a Restaurant Owner, I want the dishes that are off at the top, so that I don't forget them.
21. As a Restaurant Owner, I want to add, change and delete dishes, so that the menu is right.
22. As a Restaurant Owner, I want "turn it off" offered when I delete, so that I don't lose a dish by mistake.

### Hours, pause and history

23. As a Restaurant Owner, I want to stop new orders with one tap, so that a full kitchen can catch up.
24. As a Restaurant Owner, I want every page to say that I'm paused, so that I don't forget to start again.
25. As a Restaurant Owner, I want to change my hours and hear at once if that closed me, so that I'm not surprised.
26. As a Restaurant Owner, I want my past orders with who ended them and why, so that I can look one up.

### Everyone

27. As a cook, I want the last board to stay when the connection drops, so that I can keep cooking.
28. As a cook, I want to hear when the connection is lost, so that I don't trust a silent tablet.
29. As a Restaurant Owner on a phone, I want the same pages, so that I can work away from the kitchen.
30. As a person with low vision, I want every page to work at 200% zoom and with a screen reader, so that I can use it.

## Implementation Decisions

### Scope and foundations

- **D1. English now, right-to-left ready.** Logical properties only, and an RTL screenshot of every page at the gate.
  Translation is Phase 9b.
- **D2. The workspace stays on the Angular CLI.** The constitution put off Nx until a third app. This is the third, and
  the answer is no: see ADR-0004.
- **D3. No backend change.** The app uses the committed Owner contract as it is. The reason lists were reviewed, as the
  lifecycle design (D13) asked, and stay the same.
- **D4. A picture before code.** A page or state without an approved board is drawn and approved first. If a ticket finds
  one, that part waits; the rest of the ticket goes on.
- **D5. One poll scheduler for all three apps.** Customer and Delivery each hold a nearly equal copy. It moves to
  `shared-util`, because it knows timers and page visibility and no domain. Each app keeps its own intervals. Customer
  and Delivery behave exactly as before, and their existing tests prove it.
- **D6. `shared-ui` gains the parts the boards need:** the order ring's `stuck` state, a switch, and a number with
  fixed-width digits for timers (`DESIGN.md` §3.1). None of them knows an order.

### Shell, sign-in and kitchen

- **D7. Identity.** Client `talabat-owner-spa`, scopes `openid profile roles owner.api offline_access`. The bearer token
  goes only to the Owner API origin under `/api/owner`.
- **D8. Access.** `authGuard` first, then `ownerAccessGuard`. A person without the `RestaurantOwner` role in the ID token,
  and an owner whose restaurant list is empty, both see "No kitchen on this account" with Sign out. A `403` on any call
  leads to the same page.
- **D9. One chosen kitchen.** Only its orders are read and heard, and the account window says so. The choice (its id) and
  the sound setting are kept in `localStorage`; nothing else is, and never a token or an order. If the stored kitchen is
  no longer in the list, the choice is dropped: with one kitchen left the app opens it, otherwise it asks.
- **D10. Routes.** `/orders` (home), `/menu`, `/menu/new`, `/menu/:productId`, `/history`, `/hours`, `/no-kitchen`, the
  sign-in and sign-out callbacks, `/signin-unavailable` and not-found. From 1024px, the dish editor is a panel beside the
  list; below it, a page of its own. The address is the same.
- **D11. Layout by width.** From 1024px: the rail and three columns. From 768 to 1023px: the rail and one column with a
  switcher, tickets two by two. Under 768px: one column, with tabs at the bottom. A tablet at 200% zoom therefore gets a
  narrower layout and loses nothing.
- **D12. The account button is an icon.** Identity sends the app a role and no name, so there is no letter to show.

### Orders

- **D13. The columns.** New is `AwaitingRestaurant`; In the kitchen is `Accepted` and `Preparing`; On the counter is
  `ReadyForPickup`. The server sends the oldest first and the app keeps that order.
- **D14. Reading orders every 10 seconds** (`ordersPollMs`), also **while the tab is hidden**, because the sound must
  still play. A failure doubles the wait, up to 60 seconds, as in the other apps. The kitchen's own state (open, paused,
  hours) is read every 60 seconds (`restaurantPollMs`) and after every change to it. While the board is visible, the app
  asks the browser to keep the screen on.
- **D15. Nothing is assumed.** A step shows as running, can't be pressed twice, and the ticket moves only when the server
  confirms. After every step the board is read again. A step that failed on the network is never repeated by the app.
- **D16. "It's ready now"** is in the dots menu of an `Accepted` ticket and sends `mark-ready`. "Cancel this order" is in
  the dots menu until the *Hand-over*.
- **D17. Filled button.** In the kitchen column it marks the first ticket whose agent is `ArrivedAtRestaurant`. Without
  one, it is the oldest `Preparing` ticket.
- **D18. Late.** An `AwaitingRestaurant` order past its *Acceptance Deadline* shows the ring with a red segment and "!",
  and "Late by 3 minutes. You can still accept it". **Red on a ring means "there is a problem with this order" in every
  work app.** The deadline comes from the server and the countdown uses the device's clock. It is a help and not a rule:
  the server alone decides whether the order can still be accepted.
- **D19. The order bar** is on every page while an order waits: how many, the oldest, its time left and "Show". It is
  aubergine, and hibiscus for the last three minutes and when late. "Show" opens the board, on New, at that ticket.
- **D20. Sound.** A new order rings at once and then every 20 seconds; in the last three minutes, and when late, every 5
  seconds. It stops when no order waits. Tones are made in the browser, with no sound files. Until the first tap the
  browser blocks sound, so the app says "Sound is off". The owner may also mute it, and the same strip then stays.
- **D21. Reject and cancel** offer only the codes of their own list. `Other` needs a note, up to 500 characters. The window
  says that the customer sees the reason and never the note. A refused request keeps the choice and the note.
- **D22. After "A dish ran out"** succeeds, the same window asks which one, with a switch for each dish of the order.
  Nothing turns off by itself. A dish that is no longer on the menu is left out. It is a second step of the window and not
  a strip, so that no ticket moves.
- **D23. Someone was faster.** On `409` the app reads that order again, says what happened ("Salma cancelled 41") and
  refreshes the board.

### Menu

- **D24. The switch** calls `mark-unavailable` or `mark-available` at once. The undo strip lasts ten seconds and calls the
  opposite. The dish keeps its place until the strip ends, then joins "Off now" at the top. A second switch in that time
  replaces the strip and settles the first dish.
- **D25. Name, "What's in it" and price are all required,** because the API requires them. `DuplicateProduct` shows under
  the name. A new dish is on the menu as soon as it is saved. Photos can't be added before Phase 9.
- **D26. Deleting asks first** and offers "Turn it off" as the other answer.

### Hours, pause and history

- **D27. Pausing is one tap,** with no question. The strip "You're paused" then stays on every page with "Start taking
  orders", and the tag beside the kitchen's name says Paused.
- **D28. Any valid hours can be saved.** The answer carries `isOpen`. If the kitchen is now closed, the app says "Saved.
  You're closed now". Equal times are refused by the server (`InvalidOpeningHours`), and the field says so.
- **D29. History** shows 20 orders a page with Newer and Older. A tap opens the order: dishes, prices, total, agent, and
  for an ended one who ended it, the reason and the note. There is no search or filter, because the API has none.

### Strips and connection

- **D30. One strip at a time,** under the order bar: a lost connection first, then paused, then sound.
- **D31. A lost connection** keeps the last data, greyed, with its time and its buttons off. A low tone plays once after a
  minute, and a high one when the data is back. Muting silences these too.

### Contract used

All of `owner-api.json`: 20 operations under `/api/owner`. `api-owner` is generated like `api-delivery`, with enums as
string-literal unions. `OwnerErrorCode` holds the wire codes the pages branch on: `RestaurantNotFound`, `OrderNotFound`,
`ProductNotFound`, `DuplicateProduct`, `InvalidOpeningHours`, `ValidationFailed`, `ConcurrencyConflict`,
`InvalidOrderFulfillmentStatusTransitionException`, the four `Reason…Exception` codes the Delivery app already uses, plus `SessionExpired`, `AccessDenied` and `Unknown`.

### Modules

| Place | Holds |
|---|---|
| `api-owner` (generated) | The Owner client |
| `shared-util` | The poll scheduler |
| `shared-ui` | Ring `stuck` state, switch, fixed-width number |
| `owner/core` | Errors, access guard, chosen kitchen, active orders, sound, screen wake lock, connection state |
| `owner/layout` | Rail, bottom tabs, header, order bar, strips, account window |
| `owner/features/{orders,menu,history,hours,auth}` | One lazy feature each |

The active orders live in `core`, because the bar and the sound need them on every page and a feature can't import
another one.

## Work order

Strictly sequential: **T0 → T1 → T2 → T3 → T4 → T5 → T6 → Gate.**

| Ticket | Slice | Decisions |
|---|---|---|
| T0 | Documents: this design, boards 38 and 39, ADR-0004, constitution v3.1.0, `DESIGN.md`, `ROADMAP.md` | all |
| T1 | Shared parts: poll scheduler, ring `stuck`, switch, fixed-width number; the Owner contract and client in their own commit | D3, D5, D6 |
| T2 | The app: shell, sign-in, access, choosing a kitchen, layouts, CI | D1, D7–D12 |
| T3 | The board: columns, tickets, accept, start cooking, ready, polling, lost connection | D13–D18, D23, D30, D31 (without tones) |
| T4 | Reject, cancel, "which dish ran out", the order bar and every sound | D19–D22, D31 (tones) |
| T5 | The menu | D24–D26 |
| T6 | Hours, pause and history | D27–D30 |
| Gate | Live E2E, screenshots, final PR | — |

## Testing Decisions

- **What a good test is here:** it uses the app as a person does (open, tap, type) and checks what they see and hear, where
  they end up, and which calls reach the generated client. It never checks signals, private state or CSS class names.
- **Seams, highest first:**
  1. **Owner app routes.** The real routes, guards, stores and pages, with the generated `api-owner` services and the auth
     store replaced by doubles. Everything between them and the DOM is real. Time is faked. The browser's own sound,
     screen wake lock and page visibility are replaced too, because the test browser doesn't have them. Covers T2 to T6.
  2. **Shared libraries through their public surface:** `shared-ui` components by inputs and the DOM, the poll scheduler
     with fake timers, and the `core-auth` token rule. The Customer and Delivery suites prove that they didn't change.
     Covers T1 and test 8.
  3. **Contract tooling:** generate and verify the client. Covers T1.
  4. **Live E2E** with Playwright against the running backend. Covers the gate.
- **Prior art:** the Delivery app's queue, active delivery and access guard tests; the order ring and slide tests; the
  contract tooling tests; the `e2e-delivery` suite.
- **Test-first:** each ticket commits its tests failing, then makes them pass.

### Test catalogue

**T1**

1. The scheduler waits its interval, doubles after a failure up to 60 seconds, and resets after a success.
2. With hidden polling off it stops in a hidden tab and polls when visible again. With it on it keeps going.
3. It stops for good when its owner is destroyed. The two old copies' own
   tests move here; every Customer and Delivery page and store test about polling passes unchanged.
4. The ring's `stuck` state shows its red segment, "!" and its name for screen readers.
5. The switch works by click, Space and Enter, exposes its state, and shows On or Off in words.
6. The fixed-width number is read as one number by a screen reader and stays left-to-right inside RTL text.
7. The Owner client is generated and `api:verify` passes for all three clients.

**T2**

8. The token goes to `/api/owner/...` on the configured origin and nowhere else (`/api/ownerx`, other origins).
9. Without a session, `authGuard` starts sign-in. A signed-in person without the role sees "No kitchen on this account".
10. One kitchen opens directly, several ask first, and none shows the no-kitchen page.
11. The chosen kitchen survives a reload. A stored kitchen that is gone is dropped.
12. Every feature route is lazy, and the bundle audit passes for `owner`.
13. An unlisted kitchen says "Not on the market yet" and its menu and hours still open.

**T3**

14. Each status lands in its column with its ring, and the server's order is kept.
15. Accept, start cooking, ready, and "It's ready now" from `Accepted` call their endpoint once, even on a double tap.
16. The ticket moves only after the server confirms. A network failure leaves it, says so and repeats nothing.
17. The countdown follows the *Acceptance Deadline*. Past it, the ticket is late, red, and can still be accepted.
18. The filled button follows D17.
19. A `409` explains what happened and refreshes the board.
20. The board is read every 10 seconds, also in a hidden tab.
21. After a lost connection the last board stays, with its time and its buttons off, and recovers by itself.
22. Loading, empty ("All quiet"), paused, closed and error states show.

**T4**

23. Reject and cancel each offer exactly their own codes. `Other` can't be sent without a note.
24. A refusal keeps the choice and the note.
25. After "A dish ran out", the window lists the order's dishes that are still on the menu. "Done" changes nothing by itself.
26. The bar shows on every page while an order waits, with the count, the oldest and its time, and turns red at three
    minutes.
27. "Show" opens New at that ticket.
28. The sound rings on arrival, every 20 seconds, then every 5, and stops when no order waits.
29. When the browser blocks sound, or the owner mutes it, "Sound is off" stays until it is on.
30. A connection lost for a minute plays its tone once, and its return plays the other once.

**T5**

31. A switch calls its endpoint, and Undo within ten seconds calls the opposite.
32. The dish moves to the top only when the strip ends.
33. Adding and changing a dish require all three fields. A duplicate name shows under the name.
34. Deleting asks first, and "Turn it off" marks it *Unavailable* instead.
35. The empty menu shows the form. A dish without a photo says "No photo yet".

**T6**

36. Pausing is one tap, shows the strip on every page, and "Start taking orders" ends it.
37. Saving hours shows the server's result, including "You're closed now". Equal times show the refusal at the field.
38. The description can be changed. The name and the pickup address can't.
39. History pages with Newer and Older and the real total.
40. A past order shows its dishes, total, agent, and for an ended one the actor, reason and note.
41. With several strips due, only the first by D30 shows.

**Gate** (live backend)

42. Receive → accept → start cooking → ready, and the ticket leaves the board at the *Hand-over*.
43. Reject with a reason, and cancel after accepting with a reason. The customer sees the reason and not the note.
44. A dish with a unique name is added, changed, turned off, on, and deleted. No seeded dish is touched.
45. Pause and hours are changed and put back.
46. Every page at 320, 768, 1024 and 1280px, at 200% zoom, and in RTL.

**Fixtures.** `prepare` already creates the test owner of Cairo Grill, *Listed* and not *Paused*. The suite places its
orders as the test customer and moves the delivery side with `advance-order`. No catalog-restore command is added: test 44
leaves only a *Removed* dish behind. The owner's password comes only from `E2E_OWNER_PASSWORD`.

## Out of Scope

- Everything on boards 35 to 37, and the parts that `ROADMAP.md`, Design coverage, gives to later phases.
- Push, SignalR and notifications. SignalR comes in Phase 11 and starts with this app; polling stays as its fallback.
- Arabic and night mode (Phase 9b), and photo upload (Phases 8 and 9).
- Cancelling late orders automatically (Phase 11), staff accounts, and several kitchens on one board.
- Any backend change.

## Known limits

- **A hidden tab can be slowed down by the browser,** so an order may ring late there. The app keeps the screen on while
  it is visible. Only push notifications (Phase 18) reach a closed app.
- **A wrong device clock shows a wrong countdown.** The server's decision is not affected.
- **After a reload, sound needs one tap.** Browsers require it.
