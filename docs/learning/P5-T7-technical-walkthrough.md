# P5-T7: The agent's delivery history

Ticket: [#36](https://github.com/engakhattab/talabat-frontend/issues/36) · Design:
`specs/007-delivery-agent-app/design.md` (D19, user stories 51–56; test catalogue T7 #62–#66) · ADR:
`docs/adr/0002-delivery-app-foundations.md`.

## 1. Domain and business intent

Glossary terms (backend `CONTEXT.md`): a **Delivery** is the agent's job of carrying one order. It ends `Delivered`,
`Cancelled` (the order was cancelled while the agent held it) or `Failed` (the agent reported a **Delivery Failure**
with a **Reason Code** after pickup). Until then it is active: `Assigned`, `ArrivedAtRestaurant`, `PickedUp`,
`OutForDelivery`.

"Your deliveries" lists every delivery the agent was assigned, as `GET /api/agent/deliveries/history` returns it.

| Part | Decision | Who enforces it |
|---|---|---|
| Every record, newest first, active ones included; no pagination, no client filter | D19, user story 51 | **The backend** chooses the records and their order (`OrderByDescending(CreatedAt)`); the UI renders the array as is |
| Loading, retryable error, empty and data states | #62 | — |
| Status in words, drop-off address, assigned and hand-over times; a null time is "—" | D19, #63 | **The backend** sets each time when the step happens; the UI never guesses one |
| A reason in words whenever the API returns one | D19, #64 | **The backend** decides which records carry a `reasonCode` |
| An active record never reads as completed; title "Your deliveries" | D19, #65 | — |
| A fresh read on every visit | D19, #66 | — |

**Known backend gap.** The backend's `GetDeliveryHistoryHandler` fills `reasonCode` only for `Cancelled` records, from
the order's fulfillment (design Q20). For a `Failed` record the aggregate stores `Delivery.FailureReasonCode`, but the
handler does not map it, so the API returns `reasonCode: null`. The contract already has the field with the same
`FulfillmentReasonCode` type, so the fix is a handler mapping only, with no contract change and no client regeneration.
The UI already shows a reason whenever one arrives, so it will show the Failed reason as soon as the backend sends it.
The orchestrator owns the backend follow-up with the project owner.

## 2. Flow through the app

**Opening `/history`.** The shell's guards (`authGuard`, then `deliveryAccessGuard`, T4) run, then the lazy
`HistoryPage`. Its constructor calls `load()`: `loadState = 'loading'` → generated
`DeliveriesApiService.getDeliveryHistory()` → interceptors (correlation id; bearer token only on the exact Delivery API
origin + `/api/agent`; ProblemDetails → `deliveryErrorInterceptor` → typed `DeliveryError`) →
`GET /api/agent/deliveries/history`.

**Back again.** The array goes into the `deliveries` signal with `loadState = 'loaded'`. Any failure sets `'failed'`.
The page does not branch on an error code: every failure is the same retryable error. A 401 is handled by the auth
interceptor, which ends the session.

**The template** (`@if` / `@for`): `loaded` and empty → empty state; `loaded` with records → one card per record;
`failed` → `tal-error-state` whose "Try again" calls `load()`; otherwise `tal-spinner` ("Loading your deliveries",
`role="status"`).

**Each record**: a status chip with `DELIVERY_STATUS_COPY[status]`; "Deliver to" with `addressLine(...)`; a `<dl>` with
"Assigned" and "Handed over". Each time is a `<time datetime="<UTC value>">` showing `formatDateTime` (local date and
time), or "—" when null. Below that comes "Reason: …" from `FULFILLMENT_REASON_COPY` when `reasonCode` is non-null.

There is no polling (D15 polls only the queue and the active delivery). There is no cache either: the route component
is created on every visit, so every visit reads the server.

## 3. File-by-file breakdown

| File | What and why |
|---|---|
| `projects/delivery/src/app/ui/delivery-status-copy.ts` (moved from `features/active-delivery/`) | `DeliveryStatus` → words. It moved to the app's `ui` because two features now show a status, and features never import each other. |
| `projects/delivery/src/app/ui/address-line.ts` (new; was a private function of the active delivery page) | One address line, with the floor left out when missing. It moved for the same reason. |
| `projects/delivery/src/app/ui/fulfillment-reason-copy.ts` (new) | Words for **every** `FulfillmentReasonCode`, because the history shows cancellation reasons as well as the agent's four failure reasons. The agent's four use the failure dialog's wording. |
| `.../features/active-delivery/active-delivery.page.ts` | Imports the two moved helpers. No behaviour change. |
| `.../features/history/history.page.ts` | The placeholder becomes the page: one read per visit, four states, record cards. The state is two signals on the page, with no store, because nothing else reads it. |
| `.../features/history/history.page.spec.ts` (new) | 14 route-level tests (`RouterTestingHarness` + doubles), #62–#66. |
| `app.routes.spec.ts`, `agent-access.spec.ts` | Their `DeliveriesApiService` double gains `getDeliveryHistory: () => of([])`, because `/history` now reads the server. |

## 4. Tricky concepts and decisions

- **Render what the backend returns, in its order.** The page never sorts, filters or groups. Sorting by `assignedAt`
  would actually be wrong: the backend orders by the delivery's creation time, and `assignedAt` can be null. The
  "lists every record in the order the API returns it" test pins the rendered order to the API's array.
- **UTC in, local time out, nothing guessed.** The API sends UTC instants (B1). `formatDateTime` (shared-util) formats
  them with `Intl` in the device's time zone. The `<time datetime>` attribute keeps the exact UTC value for assistive
  technology and for tests. A null time shows "—", and the `<time>` element is left out, so no invented value is ever
  machine-readable. The test asserts the date text against a literal that holds in every time zone from UTC−8 to
  UTC+14. It does not recompute the value with `Intl`, which would make the test tautological.
- **"Handed over", not "Delivered".** The first version labelled the `deliveredAt` row "Delivered", so an active record
  read "Delivered —" at a glance. #65 caught it: an active record must carry no delivered or completed wording, so the
  row is now "Handed over". The status chip stays the only statement of where the delivery is.
- **Show the reason whenever there is one.** D19 says "reason for failed records", but the backend decides when a
  reason exists: today it sends one for Cancelled records and (pending the gap above) none for Failed ones. Showing
  the reason whenever `reasonCode` is non-null, without checking the status, keeps the client from second-guessing
  the server.
- **A fresh read on every visit.** No service-level cache and no `RouteReuseStrategy`. #66 passed on its first run,
  because the #62 page already read the server on every visit. It was then checked against a temporary module-level
  cache, under which it fails, so it stays as a real regression guard.
- **Accessibility.** Status is text, not colour (DESIGN.md §8.1). Times are real `<time>` elements. The only control,
  "Try again", is the shared button, which the Delivery skin sizes to the 56px
  `--tal-touch-target`. The page adds no physical-direction CSS (only
  `gap`, margins on the block axis and a grid), so it works in RTL.
- **Not taken:** pagination or "load more" (out of scope in D19); a terminal-only filter (out of scope); a detail view
  per record (the issue asks for none); a history store in `core` (only this page reads the data).

## 5. Commit trail

| Commit | Proves |
|---|---|
| `508e8bf` refactor | Status copy and address line move to `ui/`, with every existing test unchanged and green. |
| `998a937` test / `b448f13` feat | Loading, retryable error, empty, and records in API order (#62); the route doubles gain `getDeliveryHistory`. |
| `3132356` test / `3604a91` feat | Status words, address, local times in `<time datetime>`, null → "—" (#63). |
| `5021bab` test / `6d22198` feat | A reason in words whenever the API returns one (#64). |
| `9c8f11a` test / `c85ed47` fix | Active records never read as completed; the title (#65). |
| `9d9eced` test | A fresh read on every visit (#66): a guard test, checked against a temporary cache. |

Each of the first four test commits was run and seen failing on assertions before its implementation commit.

## 6. Self-check questions

1. Why would sorting the history by `assignedAt` on the client be wrong, even though the API returns "newest first"?
2. Why does the page show "Reason: …" on any record with a `reasonCode` instead of only on `Failed` ones, and what
   does that mean for the known backend gap?
3. What does `<time datetime>` add over plain text, and why is it left out when the time is null?
4. Which test caught the "Delivered —" mislabel, and why is the status chip the only completion signal?
5. #66 passed on its first run. How was it shown to be a real test and not a tautology?
