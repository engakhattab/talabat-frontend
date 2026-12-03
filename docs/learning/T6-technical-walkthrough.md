# T6 technical walkthrough: order status, timeline and polling

Ticket: [#11](https://github.com/engakhattab/talabat-frontend/issues/11) · Design: `specs/006-customer-order-tracking/design.md`
**D13** (polling), **D14** (timeline), **D16** (order details replaces confirmation), §4 T6 (tests 32–52), §4.1.

## 1. Domain and business intent

A customer wants to know **where every order is**. The backend derives one *Customer Order Status* per order (backend
D9): the normal path `Placed → Accepted → Preparing → ReadyForPickup → OnTheWay → Delivered`, and three ways off it:
`Rejected`, `Cancelled`, `DeliveryFailed`. Who stopped an order is a `CancellationActor` (`Customer`, `Restaurant`,
`Admin`, `System`); why is a *Reason Code* (`FulfillmentReasonCode`, backend D13).

Rules in play:

- **Backend is authoritative (Principle I).** The status, `deliveryAgentAssigned`, `cancelledBy` and `reasonCode` come
  from `GET /api/me/orders` and `GET /api/me/orders/{id}` byte for byte. The UI never infers a status, never moves an
  order along the path and never invents a time.
- **D14: a position, not a log.** The contract exposes only the *current* status, no history, so the stepper marks
  steps before it as done, the current one with `aria-current="step"` and the rest as pending. The only time shown is
  `placedAt`, beside Placed. `Preparing` is optional in the backend, so it simply shows as done once the order is past
  it (an order can go Accepted → ReadyForPickup).
- **D14: off the path.** `Rejected` / `Cancelled` get a card (status, who cancelled, reason) and **no stepper**: a
  restaurant may cancel after accepting, so the step where the order stopped is unknown. `DeliveryFailed` is known to
  happen after On the way, so it shows the path up to On the way plus a failure marker and the reason.
- **D14: reason codes are additive.** The UI maps each code to a customer sentence; an unknown code (a newer backend)
  renders "Other reason" instead of a raw identifier.
- **D13: polling, not push.** Details every `orderStatusPollMs` (10 s), list every `orderListPollMs` (20 s) and only
  while the page shows a non-terminal order; both stop at terminal, pause while the tab is hidden, stop on destroy, and
  back off to 60 s on failure while keeping the shown data. Intervals live in runtime config.
- **D16:** the `:orderId` route is now an order **details** page. The hard-coded "Order confirmed" chip (it claimed a
  status the backend never sent) is gone; "Cash on Delivery" stays as static copy (no payment model yet).
- **D15 (partly):** `AppErrorCode` gains `OrderNotFound`, the `errorCode` the backend's `GetOrderDetailsHandler`
  already returns for a missing or foreign order. Pages branch on the code, never on the raw 404.

## 2. Flow through the app

```
/orders (lazy, authGuard → profileGuard)
  └─ OrdersPage
       resource({ params: currentPage, loader: loadOrders(page) })
         └─ OrdersApiService.getOrders({ page, pageSize: 10 })  (generated)
              → correlation-id → bearer (exact origin + /api/me) → problem-details interceptors
         ok   → lastLoaded = response; poller.settled({ ok, keepPolling: any non-terminal })
         fail → lastLoaded for this page? return it + refreshFailed; poller.settled({ ok: false })
                otherwise poller.halt(); throw → typed AppError → error state
       poller (createPollScheduler, orderListPollMs) → orders.reload() → same loader
       template: spinner (first load / page change only) · error · empty · cards
                 card = Order #id · date · restaurantName · <tal-status-chip> · <tal-order-progress-dots> · items · total

/orders/:orderId (route param bound with withComponentInputBinding)
  └─ OrderDetailsPage
       effect(orderId) → untracked(load(id, 'initial'))
       load → OrdersApiService.getOrderDetails({ orderId })
         ok   → announce if a poll changed the status; poller.settled({ ok, keepPolling: !terminal })
         fail on a poll (not OrderNotFound) → keep order, "Couldn't refresh", poller.settled({ ok: false })
         OrderNotFound / first-load failure → poller.halt() → error / not-found state
       template: aria-live region · spinner · error · data:
                 header (id, restaurant, placed, chip, Cash on Delivery)
                 Rejected/Cancelled → stopped card    else → <tal-order-timeline>
                 address · items · total · back links
```

Both pages keep the four view states. Polling never brings back the spinner: only a first load or a page change does.

## 3. File-by-file breakdown

**Libraries**

- `core-config/src/lib/app-config.ts`, `provide-app-config.ts` (+ spec, test 52): `AppConfig` gains
  `orderStatusPollMs` and `orderListPollMs`; the parser requires both as positive integers (the allow-list of public
  keys grows with them). Runtime config is `core-config`'s job and the values are deployment knobs, so they are not
  constants in the feature.
- `customer/public/assets/config.json`: the two values, 10000 and 20000.
- `core-http/src/lib/app-error.ts` (+ interceptor spec, test 49b): `OrderNotFound` in `AppErrorCode`. The interceptor
  already maps any known `errorCode`, so no interceptor code changed. `core-http` stays domain-neutral in shape: it only
  lists codes the backend emits.
- Test fixtures that build an `AppConfig` (`core-auth` specs, `generated-client-auth.integration.spec.ts`,
  `app.routes.spec.ts`) gain the two keys so they still type-check; `app.routes.spec.ts` needs it because it renders the
  real `OrdersPage`, which now injects `APP_CONFIG`.

**Orders feature** (`customer/src/app/features/orders/`)

- `polling/poll-scheduler.ts`: `createPollScheduler({ intervalMs, poll })`. A feature helper, not a `core-*` library,
  because only the order pages poll today (move it when a second feature needs it). It is a function called in an
  injection context (a field initializer) so it can `inject(DOCUMENT)` and `inject(DestroyRef)` without constructor DI.
  The page reports every finished load through `settled({ ok, keepPolling })`; the scheduler owns the timer, the
  backoff and the visibility listener.
- `copy/order-status-copy.ts`: `ORDER_STATUS_COPY`, one record per *Customer Order Status*: label, chip tone
  (`DESIGN.md` §2: preparing family = warning, on the way = info, delivered = success, off-path = error), position on
  the normal path and whether it is terminal. Typed as `Record<CustomerOrderStatus, …>`, so a new status in a future
  contract fails the build instead of rendering nothing.
- `copy/order-reason-copy.ts`: `orderReasonCopy(code)`, every `FulfillmentReasonCode` → a sentence, unknown → "Other
  reason", `null` → nothing.
- `components/order-timeline.component.ts`: presentational stepper (`input()` only: status, `placedAt`,
  `deliveryAgentAssigned`, `reasonCode`). An `<ol>` with `data-state` per step; "Delivery Agent assigned" under the
  current step.
- `components/order-progress-dots.component.ts`: six dots for the normal path with `role="img"` and an "Step n of 6"
  label; renders nothing off the path (the chip already says Rejected / Cancelled / Delivery failed).
- `pages/order-details.page.ts` (renamed from `order-confirmation.page.ts`, git keeps the history): status header,
  stopped card or timeline, live region, refresh notice, polling.
- `pages/orders.page.ts`: restaurant name, chip, dots, a Refresh button, the refresh notice and list polling.
- `orders.routes.ts`: `:orderId` lazy-loads `OrderDetailsPage`.
- `styles.css`: `.tal-stepper__*` rules (rail on `border-inline-start` with `inset-inline-start`, so it follows the
  writing direction) and the first `:dir(rtl) .tal-icon-directional` rule (`DESIGN.md` §6), used by the card chevron.

**Tests**

- `pages/order-details.page.spec.ts`: the old confirmation spec moved unchanged in intent (§4.1), plus tests 38–51.
  The moved not-found test now uses the typed `OrderNotFound` code instead of a bare 404 with `Unknown`, because the
  page no longer branches on raw status (constitution: errors branch on `AppErrorCode`).
- `pages/orders.page.spec.ts`: tests 32–37.

## 4. Tricky concepts and decisions

- **Backoff arithmetic.** Delay = `min(interval × 2^failures, 60 s)`. Details: 10 → 20 → 40 → 60 → 60; list:
  20 → 40 → 60. A success resets `failures` to 0. Only the 60 s cap is a code constant (the spec fixes it); the base
  intervals come from config.
- **`resource` and stale data.** `resource.reload()` is the list's poll (D13). But a failing loader puts a resource into
  the error state and `value()` then throws, which would wipe the list. So the loader catches a failure **for the page
  already shown** and returns the last good response, flagging `refreshFailed`. A failure on a new page (or on first
  load) still throws and shows the error state.
- **Spinner vs. reload.** `isLoading()` is also true while reloading, so the template uses `status() === 'loading'`
  (params changed) or "loading with no value yet" (retry after an error). Polls and Refresh keep the list on screen.
- **Effects and untracked.** The details effect reads only the route input; `load()` is called inside `untracked()`
  because `load()` reads `orderState()` and the effect must not re-run (and refetch) whenever the order changes.
- **Zoneless and fake timers.** On details, the timer calls `load()` directly, so a test's
  `vi.advanceTimersByTimeAsync` settles everything. On the list, the timer calls `reload()`, and the loader only starts
  during the next change detection, so the list spec's `advance` helper runs change detection, flushes once more, and
  detects again.
- **Hidden tab.** `visibilitychange` → hidden clears the timer; visible fetches immediately if polling is active and
  then the normal settle reschedules. A page whose orders are all terminal does not fetch on return.
- **`aria-live`.** The region is always in the DOM (a region inserted together with its text is often not announced)
  and only gets text when a **poll** returns a different status for the same order: never on first load, never for an
  unchanged poll.
- **Not taken.** A store per page (the state is page-local and two signals); a `core-*` polling library (one feature
  uses it); timestamps per step (the contract has none); a stepper for Rejected/Cancelled (the stop point is unknown);
  treating raw 401 specially (the auth layer owns expired sessions; a poll failure without `OrderNotFound` just backs
  off).

## 5. Commit trail

1. `test(orders): add failing T6 status, timeline and polling tests 32-52`: red. Moves the confirmation spec to
   `order-details.page.spec.ts`; adds the list, details, config and interceptor tests. Fails to compile (no
   `OrderDetailsPage`, no `OrderNotFound`, no poll keys).
2. `feat(orders): show order status, timeline and polling on order list and details`: green. Config keys, the error
   code, the scheduler, copy maps, the two components and both pages.
3. `docs(learning): add the T6 technical walkthrough`: this file.

## 6. Self-check questions

1. An order goes from `Accepted` straight to `ReadyForPickup`. What does the stepper show for Preparing, and why is
   that not a lie?
2. Why does the list loader return the previous response on a failed poll instead of throwing, and when does it still
   throw?
3. A poll fails three times on the details page. When exactly is the fourth attempt, and what resets the delay?
4. Why is `load()` wrapped in `untracked()` inside the details effect? What would happen without it?
5. Why does a `Cancelled` order show a card instead of a stepper, while a `DeliveryFailed` order shows a partial one?
