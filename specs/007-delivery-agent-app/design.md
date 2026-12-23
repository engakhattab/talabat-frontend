# Phase 5 — Delivery Agent App Design Document

> **The look described here (D6, direction A) is replaced by Otlob** ([ADR-0003](../../docs/adr/0003-adopt-otlob.md),
> [`DESIGN.md`](../../talabat-web/DESIGN.md)). The behaviour, routes and business rules still stand.

| | |
|---|---|
| **Status** | **Accepted — 2026-12-10** (owner grilling Q1–Q26, same day) |
| **Milestone / Phase** | M2 Delivery Agent → Phase 5 (Delivery Agent app, frontend, plus one backend prerequisite) |
| **Roadmap** | Backend repo `ROADMAP.md` (`engakhattab/Talabat_API`), row 5. The Phase 5 plan table is written there by `/to-tickets`, not by this document's PR. |
| **Supersedes (where they differ)** | `docs/talabat-delivery-frontend-roadmap.md` (written 2026-08, before the Phase 2 order lifecycle). It stays a blueprint; this document wins. See *Further Notes* for the differences. |
| **Builds on** | Backend `specs/011-order-lifecycle/design.md` (release replaces agent cancel, fail only after pickup, pickup gated on a ready fulfillment); backend `specs/012-delivery-test-readiness/design.md` (Delivery E2E fixtures); frontend ADR-0001 (direction A) |
| **Glossary** | Backend `CONTEXT.md`, the single glossary for both repositories. Terms used here: *Delivery Agent*, *Delivery Agent Application*, *Availability*, *Delivery*, *Claim*, *Release*, *Pickup*, *Hand-over*, *Delivery Failure*, *Order Fulfillment*, *Reason Code* |
| **Governance** | Frontend constitution v2.0.0 today; ticket T0 amends it to v2.1.0 (Scope Guard) before any frontend code ticket |

## Problem Statement

A Delivery Agent has no app. The backend has supported the whole delivery lifecycle since Phase 2 (claim, arrival,
pickup gated on the restaurant's readiness, out for delivery, drop-off, release before pickup, failure after pickup),
and Phase 4 gave it deterministic test fixtures, but the only way to use it is Swagger. An agent cannot sign in, say they
are ready for work, see which orders wait for an agent, claim one, follow it to the customer, give it back, or report
that it failed. A person who applied to become an agent cannot see whether their Delivery Agent Application is still
pending or was rejected.

The frontend cannot simply add a second app either: the shared foundations are Customer-shaped (the runtime config key
is named for the Customer API, the token interceptor only knows `/api/me`, and the shared HTTP library owns the
Customer's error codes), and the Delivery contract describes three enums as integers while the API actually sends their
names, so a generated client would be typed wrong.

## Solution

A second Angular app, `delivery`, on port 4300: mobile-first operational software in the direction A design system
with a denser operations skin. An approved Delivery Agent signs in through Identity (PKCE), sees and changes their
Availability, browses the waiting deliveries with the kitchen's progress shown, claims one, and is walked through the
exact lifecycle with one dominant next action at a time. Pickup stays disabled, with the kitchen's status shown, until
the restaurant marks the order ready. Before pickup the agent may release the delivery; after it, they may report a
Delivery Failure with a reason code. A history screen lists every delivery the agent was assigned. A signed-in person
without the agent role sees the true state of their Delivery Agent Application.

Before the app, the backend publishes the three enums as strings (B1), and the shared frontend libraries become
app-neutral without changing the Customer app's behaviour (T1).

## User Stories

### Signing in and access

1. As a Delivery Agent, I want to sign in through the Talabat sign-in page, so that I use the same account and password everywhere.
2. As a Delivery Agent, I want to be sent back to the screen I asked for after signing in, so that a sign-in never loses my place.
3. As a Delivery Agent, I want to sign out from any screen, so that nobody else can act as me on a shared phone.
4. As a Delivery Agent, I want my session to stay valid while I work and be renewed silently, so that I am not thrown out mid-delivery.
5. As a Delivery Agent whose session expired, I want to be asked to sign in once, without a loop, so that I can carry on.
6. As a Delivery Agent, I want my access token sent only to the Delivery API, so that no other site can use it.
7. As an applicant, I want to see that my Delivery Agent Application is under review, so that I know I am waiting and not broken.
8. As an applicant, I want to be told plainly when my Delivery Agent Application was not approved, so that I stop waiting.
9. As an applicant who was just approved, I want one "Continue" action that signs me in again with my new access, so that I do not have to guess what to do.
10. As a signed-in person with no Delivery Agent Application, I want to be told this account has none and be able to sign out, so that I can switch to the right account.
11. As an applicant, I want the app never to promise an approval time, so that I am not misled.

### Availability

12. As a Delivery Agent, I want to see my current Availability as the server knows it, so that I trust what the screen says after a reload.
13. As an offline Delivery Agent, I want one clear "Go online" action, so that I can start taking work.
14. As an available Delivery Agent, I want a "Go offline" action, so that I stop receiving work when my shift ends.
15. As a busy Delivery Agent, I want no online/offline action, only "On a delivery", so that I cannot leave a delivery stranded.
16. As a suspended Delivery Agent, I want a clear suspended message and no work actions, so that I know to contact operations.
17. As a Delivery Agent, I want a refused Availability change to explain itself and show my real state, so that the screen never lies.

### Queue and claim

18. As a Delivery Agent, I want to see the deliveries waiting for an agent, so that I can choose one.
19. As a Delivery Agent, I want each waiting delivery to show the restaurant, its pickup address and how far the kitchen has got, so that I can judge which one to take.
20. As a Delivery Agent, I want to see how long a delivery has been waiting, so that I can help the oldest orders first.
21. As a Delivery Agent, I want the queue to show no customer details before I claim, so that customers' privacy is protected.
22. As an offline Delivery Agent, I want to still browse the queue but be told to go online to claim, so that I can plan before starting.
23. As a Delivery Agent, I want to claim a delivery with one tap that cannot fire twice, so that I never claim two by accident.
24. As a Delivery Agent, I want to be taken to my active delivery right after a claim, so that I can start moving.
25. As a Delivery Agent who lost a claim race, I want to be told another agent took it and see the refreshed queue, so that I can pick another without confusion.
26. As a Delivery Agent, I want the queue to refresh itself regularly, so that I see new orders without pulling.
27. As a Delivery Agent, I want clear loading, empty and retryable error states on the queue, so that I always know what is happening.

### Active delivery

28. As a Delivery Agent, I want the app to open my active delivery when I already have one, so that I never lose track of it.
29. As a Delivery Agent, I want to see the restaurant name and full pickup address, so that I can get there.
30. As a Delivery Agent, I want to see the full drop-off address after claiming, so that I can deliver.
31. As a Delivery Agent, I want to call the customer with one tap, so that I can sort out a problem at the door.
32. As a Delivery Agent, I want the delivery's current step written in words, so that I can read it in sunlight.
33. As a Delivery Agent, I want exactly one large next action for the current step, so that I cannot press the wrong one while riding.
34. As a Delivery Agent, I want to mark that I arrived at the restaurant, so that the restaurant and the customer know I am there.
35. As a Delivery Agent at the restaurant, I want "Picked up" disabled with the kitchen's status shown while the order is not ready, so that I know I must wait and why.
36. As a Delivery Agent waiting at the restaurant, I want "Picked up" to turn on by itself when the kitchen marks the order ready, so that I do not have to keep refreshing.
37. As a Delivery Agent, I want to mark the pickup, so that the hand-over is recorded.
38. As a Delivery Agent, I want to mark that I am on my way, so that the customer sees the order is coming.
39. As a Delivery Agent, I want to mark the order delivered, so that I become available for the next one.
40. As a Delivery Agent, I want every action to show progress and be impossible to repeat while it runs, so that a slow network cannot double a step.
41. As a Delivery Agent, I want the screen to reload the delivery after every action, so that what I see is what the server recorded.
42. As a Delivery Agent, I want a step refused because the state moved on to explain itself and show the current state, so that I can continue.
43. As a Delivery Agent, I want an action that failed on the network not to be retried silently, so that I never trigger a step twice.

### Release and failure

44. As a Delivery Agent before pickup, I want to release a delivery back to the queue after confirming, so that another agent can take it when I cannot.
45. As a Delivery Agent, I want release to be impossible after pickup, so that food in my hands is never abandoned.
46. As a Delivery Agent after pickup, I want to report a Delivery Failure with a reason, so that operations can resolve it.
47. As a Delivery Agent, I want to choose from the agent's failure reasons only (customer unreachable, wrong address, customer refused, other), so that the reason means something.
48. As a Delivery Agent choosing "Other", I want to be required to write a short note, so that operations know what happened.
49. As a Delivery Agent, I want my note kept if the server refuses the report, so that I do not have to type it again.
50. As a Delivery Agent, I want release and failure placed away from the main action and always confirmed, so that I cannot trigger them by accident.

### History

51. As a Delivery Agent, I want a list of every delivery I was assigned, newest first, so that I can review my work.
52. As a Delivery Agent, I want each entry to show its status in words, the drop-off address and its times, so that I can recognise it.
53. As a Delivery Agent, I want a failed delivery to show its reason, so that I remember what happened.
54. As a Delivery Agent, I want a missing time shown as "—", never a guessed value, so that the history is honest.
55. As a Delivery Agent, I want my active delivery listed but not labelled completed, so that the list is truthful.
56. As a Delivery Agent, I want the history to include a delivery I just finished, so that it feels up to date.

### Using the app on a phone

57. As a Delivery Agent, I want large touch targets (56px, 64px for the main action), so that I can use the app with gloves or while moving.
58. As a Delivery Agent, I want a bottom navigation with Queue, Active and History, so that I can switch with my thumb.
59. As a Delivery Agent, I want the app to fit a 320px screen with no sideways scrolling, so that it works on any phone.
60. As a Delivery Agent with low vision, I want the app usable at 200% zoom and with a screen reader, so that I can work.
61. As a Delivery Agent, I want the app to look like Talabat (direction A) but clearly be the agent's tool, so that I never confuse it with the customer app.
62. As a Delivery Agent who prefers less motion, I want animations reduced, so that the app is comfortable.
63. As a Delivery Agent, I want status shown by text and not by colour alone, so that I can read it in any light.

### Operations and engineering

64. As the owner, I want the Delivery and Admin contracts to describe the enums the API really sends, so that generated clients are typed correctly.
65. As the owner, I want the shared libraries free of Customer names and codes, so that every future app can reuse them safely.
66. As the owner, I want the Customer app to behave exactly as before after the shared refactor, so that Phase 3 is not regressed.
67. As the owner, I want the Delivery client generated, verified and committed like the Customer one, so that contract drift fails visibly.
68. As the owner, I want an E2E suite that drives a real agent through the lifecycle with the Phase 4 fixtures, so that the gate is proven against the real backend.
69. As the owner, I want CI to build and test both apps, so that one app's change cannot break the other unnoticed.
70. As the owner, I want every password to come only from environment variables that I type, so that no credential is ever committed or entered by an agent.

## Implementation Decisions

### Decisions from the grilling (owner, 2026-12-10)

- **D1 — This document supersedes the delivery frontend roadmap** where they differ (Q1).
- **D2 — Backend prerequisite B1: enums as strings.** The Delivery API and the Admin API serialize enums as names. Their
  committed contracts describe `DeliveryAgentStatus`, `AgentApprovalStatus` and `VehicleType` (Admin: the last two) as
  plain integers. B1 makes the OpenAPI documents describe them as string enums with their real names
  (`Offline/Available/Busy/Suspended`, `PendingApproval/Approved/Rejected`, `Bike/Motorcycle/Car`). The wire format does
  not change. Contracts are regenerated and parity-tested; the Customer contract is untouched. One branch off `main`,
  one PR into `main` (Q2, Q22). This is Phase 5's only backend change; any other contract need stops the phase and goes
  to the owner.
- **D3 — Delivery Agent Application state is in scope, read only** (former roadmap Phase G). Registration stays on the
  Identity register page; the SPA has no registration or profile form; profile read/edit is out of scope (Q3, Q24).
- **D4 — Location reporting is out of scope** (former roadmap Phase 7): it needs a product and privacy policy and is
  not part of the gate (Q4).
- **D5 — App-neutral shared foundations (T1), no behaviour change.** Runtime config uses app-neutral keys
  (`identityAuthority`, `apiBaseUrl`, `clientId`, `scopes`, plus app-owned polling keys). `core-auth` takes the protected
  path prefix from each app (`/api/me` for Customer, `/api/agent` for Delivery) and attaches the token only on an exact
  origin match plus a path-boundary match. `core-http` keeps the transport error shape and carries the backend
  `errorCode` as an untrusted string; the Customer's typed codes move into the Customer app. The shared primitive CSS
  moves into a `shared-ui`-owned stylesheet driven by semantic variables, and each app sets the values (Q5, Q6).
- **D6 — Operations skin in `DESIGN.md` §8.1.** Same direction A tokens; hibiscus stays the one action colour (no teal);
  56px minimum touch targets, 64px primary lifecycle action, 16px body text; mobile-first for about 320–430px, and wider
  screens show a centred handset-width column. Self-hosted fonts as in the Customer app (Q6).
- **D7 — Customer data.** The queue shows no customer data (restaurant, pickup street and city, kitchen status, waiting
  time only). The active delivery shows the drop-off address and the customer's phone as a `tel:` link: exactly what the
  contract returns after a claim (Q7).
- **D8 — Failure reason codes.** The failure dialog offers exactly the agent's list from backend rule BR-FUL-009:
  `CustomerUnreachable`, `WrongAddress`, `CustomerRefused`, `Other`; the note is required for `Other` and at most 500
  characters. This follows the Phase 3 precedent (the customer cancel dialog holds its own list). The backend stays
  authoritative: a validation refusal is shown and the entered text is kept (Q8).
- **D9 — Queue visible while offline.** The queue is always readable; Claim is enabled only when the server Availability
  is `Available`, otherwise it shows "Go online to claim". A 409 refetches the Availability and the queue (Q9).
- **D10 — Constitution v2.1.0 (MINOR) and frontend ADR-0002**, docs-only ticket T0, before any code. The Scope Guard moves
  `delivery` from deferred to in scope (both of its conditions are now met). ADR-0002 records D2, D5 and D6 (Q10).
- **D11 — One glossary.** The backend `CONTEXT.md` is the glossary for both repositories; the frontend's pointers to a
  root `GLOSSARY.md` are corrected in T0 (Q11).
- **D12 — Preflight.** Before B1, a real-token PKCE smoke test: Identity and the Delivery API running, the owner signs in
  as the approved test agent in the Delivery API's Swagger UI (PKCE, `talabat-delivery-spa`), and calls the status,
  pending and active endpoints. Evidence is recorded in the Phase 5 preflight gate note. It also shows the string enum
  on the wire (Q12).
- **D13 — Ticket order** (strictly sequential): Preflight → B1 → T0 → T1 → T2 → T3 → T4 → T5 → T6 → T7 → T8 → Gate.
  Integration branch `feature/phase-5-delivery-agent-app` off `master`; one branch and PR per ticket; merge commits only;
  learning walkthroughs named `P5-T<n>-technical-walkthrough.md` (B1's lives in the backend repo) (Q13).
- **D14 — Availability control** follows the server Availability: `Offline` → "Go online" (primary); `Available` →
  "Go offline" (secondary); `Busy` → no action, "On a delivery"; `Suspended` → suspended message, no actions. The
  Availability is re-read after every command; a 409 shows a message and re-reads it. It is not polled (Q14).
- **D15 — Polling**: the active delivery every `activeDeliveryPollMs` (10 s), the queue every `queuePollMs` (20 s), both
  in the Delivery runtime config, same mechanism as the Phase 3 order polling; polling stops when the screen is left
  (Q15).
- **D16 — Pickup gate in the UI**: in `ArrivedAtRestaurant`, "Picked up" is disabled with a kitchen-status line unless
  `fulfillmentStatus` is `ReadyForPickup`. A 409 `FulfillmentNotReady` (race) refetches and shows the same line. This is a
  UX affordance; the backend decides (Q16).
- **D17 — Release and failure**: release only in `Assigned` and `ArrivedAtRestaurant`, confirmed, no reason, then back
  to the queue. Failure only in `PickedUp` and `OutForDelivery`, through the reason dialog (D8). Both are secondary, away
  from the primary action, and never shown together (Q17).
- **D18 — Routes**: `/` goes to `/active` when Busy, else `/queue`; `/queue`, `/active`, `/history`, `/application`,
  the sign-in callback, and not-found. Bottom navigation: Queue, Active, History. Guard order: `authGuard`, then the
  Delivery access guard, which sends a signed-in person without the agent role to `/application`. All feature routes
  are lazy (Q18).
- **D19 — History** shows every record the API returns (active ones included) with no pagination and no client filter;
  status as text; `reasonCode` shown for failed records; null times shown as "—"; title "Your deliveries" (Q19).
- **D20 — E2E gate suite**: a separate Playwright configuration for port 4300 that runs the backend provisioner the way
  the Phase 3 suite does. Scenarios: (1) happy path on the `notReady` fixture: go online → claim → arrive → pickup
  disabled with the kitchen status shown → `advance-order --to ReadyForPickup` → pickup enabled → out for delivery →
  delivered; (2) release on the `readyForPickup` fixture; (3) after `prepare-delivery` heals the fixtures: claim → arrive →
  pickup → failure with a reason. `restore-delivery` runs at the end. The agent password comes only from
  `E2E_AGENT_PASSWORD` (Q20).
- **D21 — CI**: the Customer workflow becomes `frontend-ci.yml` and also runs the Delivery unit tests, `api:verify` for
  both clients and the Delivery production build with its bundle budget. Live E2E stays manual dispatch (Q21).
- **D22 — Delivery error mapping**: a typed union inside the Delivery app over the wire codes as they are (several are
  exception class names; renaming them would be a contract change): `DeliveryAlreadyAssignedException`,
  `AgentNotAvailableException`, `InvalidDeliveryStatusTransitionException`,
  `InvalidDeliveryAgentStatusTransitionException`, `DeliveryTerminalStateException`, `DeliveryNotAssignedException`,
  `FulfillmentNotReady`, `DeliveryNotFound`, `DeliveryAgentApplicationNotFound`, `ConcurrencyConflict`, the reason-code
  and reason-note validation codes, and `Unknown` (generic message plus refetch) (Q23).
- **D23 — `/application` states**: `PendingApproval` → under review, no time promised; `Rejected` → not approved, Sign
  out; `Approved` while the token still lacks the role → "Continue" (signs in again to receive the role); 404
  `DeliveryAgentApplicationNotFound` → this account has no application, Sign out only (no link to register) (Q24).
- **D24 — Language and direction**: English copy only (i18n is Phase 9b); logical CSS only; an RTL smoke screenshot of
  every screen at the gate (Q25).
- **D25 — Gate evidence** in the Phase 5 gate note: the three E2E scenarios; screenshots of every screen at 320px, 200%
  zoom and RTL; the network audit showing the bearer token went only to the Delivery API's `/api/agent/*`; unit tests,
  `api:verify` for both clients and production builds of both apps (Q26).

### Modules

| Module | Change |
|---|---|
| Backend Delivery and Admin API hosts | OpenAPI enum schemas as strings (B1); committed contracts regenerated |
| `core-config` | App-neutral runtime config keys and strict validation (T1) |
| `core-auth` | Protected path prefix supplied by the app; exact origin plus path-boundary matching (T1) |
| `core-http` | Transport error only; backend code as an untrusted string (T1) |
| `shared-ui` | Owns the primitive stylesheet, driven by semantic variables (T1) |
| `customer` app | Owns its typed error codes; reads the new config keys; no behaviour change (T1) |
| Contract tooling | Copy, generate and verify the Delivery client next to the Customer one (T2) |
| `api-delivery` (new, generated) | Generated from the Delivery contract; never hand-edited; its own commit (T2) |
| `delivery` app (new) | Shell and skin (T3); access and application (T4); availability and queue (T5); active delivery (T6); history (T7) |
| `DESIGN.md` | §8.1 Delivery operations skin (T3) |
| E2E suite and CI | Delivery Playwright suite; `frontend-ci.yml` (T8) |

### Delivery app structure

Inside the app: `core` (access guard, Availability state, error mapping), `layout` (shell, bottom navigation), `ui`
(Delivery-only compositions such as the reason dialog), and `features` (`auth` with the application page, `queue`,
`active-delivery`, `history`). Features never import each other; cross-feature state (the Availability) lives in the
app's `core`. Pages own their resources and stores; presentational components take inputs and emit outputs.

### API contract used (after B1)

Agent: `GET /api/agent/status` (`DeliveryAgentStatusResponse.status`), `PUT /api/agent/status/online|offline` (204).
Applicant: `GET /api/agent/me/application` (`applicationStatus`, 404 `DeliveryAgentApplicationNotFound`).
Deliveries: `GET pending`, `GET active`, `GET history`; `POST {id}/assign`, `arrived-at-restaurant`, `picked-up`,
`out-for-delivery`, `delivered`, `release`, `fail` (`{ reasonCode, note }`). Not used: the profile endpoints and the
location update.

Lifecycle (backend-enforced, strict): `Assigned → ArrivedAtRestaurant → PickedUp → OutForDelivery → Delivered`; release
from `Assigned` or `ArrivedAtRestaurant` back to `PendingAssignment`; failure from `PickedUp` or `OutForDelivery`.

UI action matrix (derived from the active delivery's `status` and `fulfillmentStatus` only):

| `status` | Primary action | Secondary action |
|---|---|---|
| `Assigned` | Arrived at restaurant | Release |
| `ArrivedAtRestaurant` | Picked up (disabled unless `fulfillmentStatus` is `ReadyForPickup`) | Release |
| `PickedUp` | Out for delivery | Report a failure |
| `OutForDelivery` | Delivered | Report a failure |
| anything else, or unknown | none (read-only, Reload) | none |

## Testing Decisions

- **What a good test is here**: it drives the app the way a user does (route, click, type) and asserts what the user sees
  or where they end up, plus the calls made to the generated client. It never asserts private state, signals or
  internal helper functions. Mocks stop at the generated `api-*` services and the auth store; everything between them
  and the DOM is real.
- **Seams** (owner-approved, highest first):
  1. **Delivery app routes**: the real Delivery routes, guards, stores and pages through Angular's router testing
     harness, with the generated `api-delivery` services and the auth store replaced by test doubles. Covers T3–T7.
  2. **`core-config` and `core-auth` public functions** (config parsing, token eligibility), and the Customer suite
     unchanged as the "no behaviour change" proof. Covers T1.
  3. **Contract tooling** with `node --test` (generate, clean-path guard, verify). Covers T2.
  4. **Backend contract tests** (parity plus the enum schema assertions). Covers B1.
  5. **Live E2E** with Playwright against the running backend and the provisioner. Covers T8 and the gate.
- **Prior art**: the Phase 3 page tests (the page rendered through `TestBed`, the generated `*ApiService` replaced by
  `vi.fn()`, fake timers for polling); the `core-auth` interceptor and guard tests; the contract tooling tests; the
  Phase 3 Playwright suite and its provisioner helper; the backend whole-contract parity tests (Phase 4 T1).
- **Test-first**: every ticket names its tests from the catalogue below, commits them failing (red), then makes them
  pass (green). Merge commits keep the red commit visible.

### Test catalogue (written first, red → green)

**Preflight (manual evidence)**
- P1 The test agent signs in through Swagger PKCE; the token carries `delivery.api` and the `DeliveryAgent` role.
- P2 `GET /api/agent/status` returns 200 with the status as a string on the wire.
- P3 `GET pending` and `GET active` return 200 (or 404 for no active delivery) with the real token.

**B1 — Backend enums (backend tests)**
1. The Delivery contract describes `DeliveryAgentStatus` as a string enum `Offline, Available, Busy, Suspended`.
2. The Delivery contract describes `AgentApprovalStatus` (`PendingApproval, Approved, Rejected`) and `VehicleType`
   (`Bike, Motorcycle, Car`) as string enums.
3. The Admin contract describes `AgentApprovalStatus` and `VehicleType` as the same string enums.
4. `GET /api/agent/status` returns the status name, and it matches the contract's enum.
5. The parity tests pass against the regenerated committed contracts; the Customer contract is unchanged.

**T0 — Docs only**: no tests (constitution, ADR-0002, glossary pointers).

**T1 — App-neutral foundations (Vitest)**
6. The config parser accepts the app-neutral keys and rejects a missing, malformed or Customer-named key.
7. The token is attached for the configured origin and a path under the app's prefix (`/api/agent/...`).
8. No token for: a lookalike path (`/api/agentx`), another origin, a lookalike host, the Identity origin, assets.
9. The Customer app still attaches its token only under `/api/me` (existing tests kept and passing).
10. `core-http` exposes the backend code as an untrusted string; a source scan finds no Customer domain names in `core-*`.
11. The Customer app maps its own codes; its existing error-branch tests stay green.
12. The shared primitives are styled from the `shared-ui` stylesheet; the Customer design-token scan still passes.

**T2 — Delivery client (`node --test` + structural verify)**
13. The generator targets only the selected client's source folder; its clean step refuses any other path.
14. Verification of the Delivery client passes: 17 operations, the expected services and models, zero drift.
15. The 204 operations generate `void` results; the agent, approval and vehicle enums are string unions.
16. The Customer client verification is unchanged.

**T3 — App and shell (Vitest)**
17. The app boots from runtime config; a missing or malformed config shows the bootstrap failure view.
18. An unknown route shows not-found.
19. Every feature route is lazy-loaded.
20. The shell shows bottom navigation (Queue, Active, History) with the current tab marked.
21. The design-token scan covers the Delivery app (no `food-*` token, no hard-coded token hex, no physical direction utilities).
22. Navigation items and buttons use the operations-skin target sizes (56px, primary 64px).

**T4 — Access and application (Vitest)**
23. An anonymous visitor is sent to sign in with a safe return URL.
24. A signed-in Delivery Agent reaches the queue.
25. A signed-in person without the agent role is sent to `/application`.
26. `PendingApproval` shows "under review" with no time promise.
27. `Rejected` shows "not approved" and Sign out.
28. `Approved` without the role shows Continue, which starts a new sign-in.
29. 404 `DeliveryAgentApplicationNotFound` shows the no-application message and Sign out only.
30. A failed application load shows a retryable error.
31. The sign-in callback route is not guarded and cannot loop.
32. A 401 from an agent call clears the session once; a 403 shows access unavailable without a sign-in loop.

**T5 — Availability, queue, claim (Vitest)**
33. `/` goes to `/active` when the Availability is `Busy`, otherwise to `/queue`.
34. `Offline` shows Go online; it calls the command, re-reads the Availability, then shows Go offline.
35. `Busy` shows "On a delivery" and no Availability action.
36. `Suspended` shows the suspended message, no Availability action, and no Claim.
37. A 409 on an Availability command shows a message and re-reads the Availability.
38. The queue renders loading, retryable error, empty and data states.
39. A queue card shows the restaurant, pickup street and city, kitchen status in words and waiting time, and no customer data.
40. Claim is disabled with "Go online to claim" unless the Availability is `Available`.
41. Claim is single-flight (a double tap makes one call); success goes to `/active`.
42. 409 `DeliveryAlreadyAssignedException` says another agent took it and refetches the queue.
43. 409 `AgentNotAvailableException` shows a message and re-reads the Availability.
44. The queue polls every `queuePollMs` and stops when the screen is left.
45. An unknown error code shows the generic message and refetches.

**T6 — Active delivery and lifecycle (Vitest)**
46. The active delivery renders loading, retryable error, no-active (with a way to the queue) and data states.
47. It shows the restaurant and pickup address, the drop-off address, the customer phone as a `tel:` link and the status in words.
48. `Assigned`: primary "Arrived at restaurant"; Release shown; failure hidden.
49. `ArrivedAtRestaurant` with a kitchen status other than `ReadyForPickup`: "Picked up" disabled with the kitchen-status line; Release shown.
50. `ArrivedAtRestaurant` with `ReadyForPickup`: "Picked up" enabled.
51. 409 `FulfillmentNotReady` refetches and shows the kitchen-status line.
52. `PickedUp`: primary "Out for delivery"; failure shown; Release hidden.
53. `OutForDelivery`: primary "Delivered"; failure shown; Release hidden.
54. Every forward action is single-flight and refetches the active delivery after it.
55. Delivered: a confirmation, back to the queue, the Availability re-read.
56. Release asks for confirmation; dismissing makes no call; confirming releases and goes to the queue.
57. The failure dialog offers exactly the four agent codes; `Other` requires a note; the note is limited to 500 characters; submitting sends the code and note.
58. A validation refusal of the failure report shows a message and keeps the entered text.
59. An unknown or terminal status renders read-only with Reload and no actions.
60. Polling every `activeDeliveryPollMs` picks up `ReadyForPickup` and enables "Picked up"; it stops when the screen is left.
61. A network failure during an action is not retried; the active delivery is refetched instead.

**T7 — History (Vitest)**
62. History renders loading, retryable error, empty and data states.
63. Each record shows the status in words, the drop-off address and its times; a null time shows "—".
64. A failed record shows its reason.
65. An active record is not labelled completed; the screen is titled "Your deliveries".
66. Opening history after a delivery ends shows it (fresh load, no stale cache).

**T8 — E2E and CI (Playwright, live backend)**
67. Happy path on the `notReady` fixture, with pickup blocked until `advance-order` marks it ready.
68. Release on the `readyForPickup` fixture.
69. Failure after pickup with a reason code, on healed fixtures.
70. Network audit: the bearer token is sent only to the Delivery API under `/api/agent/`.
71. CI runs the Delivery unit tests, both `api:verify` checks and the Delivery production build.

**Gate checks**
- G1 Every unit suite green (Customer, Delivery, every library); `api:verify` for both clients; production builds of both apps within budget.
- G2 E2E 67–70 green against the running backend, ending with `restore-delivery`.
- G3 Screenshots of every Delivery screen at 320px and 200% zoom, plus an RTL smoke screenshot of each.
- G4 The Customer app's Phase 3 E2E still passes (shared foundations not regressed).

## Out of Scope

- Location reporting, maps, navigation and ETA (roadmap Phase 14+); background tracking.
- Agent profile read or edit; any registration UI in the SPA (registration stays on the Identity page).
- Approving, rejecting or suspending agents (Admin app, Phase 9).
- Customer or restaurant contact beyond the phone number the contract returns; order contents; proof of delivery.
- History pagination or a terminal-only history.
- Real-time updates (SignalR) and notifications (Phase 11).
- i18n and Arabic copy (Phase 9b); dark mode; PWA or offline support.
- Any backend contract change other than B1.

## Further Notes

- **Where the old delivery roadmap is wrong today**: it plans an agent cancel (replaced by release before pickup and
  failure only after it, backend Phase 2); a teal FoodDash accent (replaced by direction A, ADR-0001); "no Availability
  read" (`GET /api/agent/status` exists); "Phase G blocked" (the applicant endpoints exist and accept a signed-in
  applicant without the agent role); "no restaurant or customer details" (the active delivery now carries pickup and
  drop-off addresses and the customer phone); 13 operations (now 17).
- **Fixture prerequisites**: the provisioner's `prepare` creates the test Admin and an approved, online test agent;
  `prepare-delivery` returns `orders.notReady` and `orders.readyForPickup` and heals touched fixtures; `restore-delivery`
  resets them. The agent can hold only one active delivery, so the E2E scenarios run one after another.
- **Risk**: the Phase 1 refactor touches every Customer HTTP path. The unchanged Customer suite and the Phase 3 E2E (G4)
  are the guard; T1 adds behaviour only where the tests above name it.
- **Phase position**: M2 Delivery Agent, Phase 5 current; Phases 0–4 complete; next is Phase 6 (Restaurant Owner
  capability and API, backend).
