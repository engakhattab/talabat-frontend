# P5-T5: Availability, the pending queue and Claim

Ticket: [#34](https://github.com/engakhattab/talabat-frontend/issues/34) · Design:
`specs/007-delivery-agent-app/design.md` (D7, D9, D14, D15, D18, D22; test catalogue T5 #33–#45) · ADR:
`docs/adr/0002-delivery-app-foundations.md`.

## 1. Domain and business intent

Glossary terms (backend `CONTEXT.md`): **Availability** is whether a Delivery Agent can take work right now:
`Offline`, `Available`, `Busy` (carrying a delivery) or `Suspended` (by an Admin). A **Delivery** waits in the queue
(`PendingAssignment`) until an agent **Claims** it, that is, takes it for themselves (the API calls it `assign`).

What T5 delivers:

| Part | Decision | Who enforces it |
|---|---|---|
| `/` opens `/active` when Busy, otherwise `/queue` | D18, #33 | Routing only; **the backend** reports the status |
| The Availability control: Offline → Go online; Available → Go offline; Busy → "On a delivery"; Suspended → message, no action | D14, #34–#36 | **The backend** accepts or refuses each transition (`User` aggregate); the UI only offers the command the current status allows |
| Every command is followed by a re-read; a refusal shows a message and the re-read state | D14, #37 | The UI never flips the status by itself |
| The queue is always readable, polled every `queuePollMs`, with loading, retryable error, empty and data states | D9, D15, #38, #44 | **The backend** decides which deliveries wait and their order |
| A card shows restaurant, pickup street and city, kitchen status in words and waiting time; no customer data | D7, #39 | **The backend** returns no customer data in `PendingDeliveryResponse`; the card also names each field it shows |
| Claim enabled only when Available, single-flight, success → `/active` | D9, #40–#41 | **The backend** refuses a claim by an agent who is not available (`AgentNotAvailableException`) or for a delivery already taken (`DeliveryAlreadyAssignedException`) |
| A refused claim branches on the typed code: lost race → message + queue re-read; not available → message + Availability re-read; anything else → generic message + both | D22, #42, #43, #45 | The UI reflects the server's verdict |

No backend change was needed: `GET /api/agent/status`, `PUT /api/agent/status/online|offline` (204/409),
`GET /api/agent/deliveries/pending` and `POST /api/agent/deliveries/{id}/assign` (200/404/409) were all in the
committed contract.

## 2. Flow through the app

**Opening `/`.** The router matches the Delivery shell (`authGuard`, then `deliveryAccessGuard`, from T4), then its
empty child, which has `canActivate: [availabilityHomeGuard]` and `children: []`. The guard calls
`AvailabilityStore.refresh()` (generated `AgentStatusApiService.getCurrentDeliveryAgentStatus()` → interceptors:
correlation id, bearer token on the exact Delivery origin + `/api/agent` path, ProblemDetails → `deliveryErrorInterceptor`)
and returns a `UrlTree`: `/active` when the read succeeded with `Busy`, otherwise `/queue`. The empty children never
render.

**The queue screen.** `QueuePage` (lazy) re-reads the Availability and the pending list on entry. The Availability
goes into the root `AvailabilityStore` (signals); the list into page signals (`deliveries`, `queueState`,
`refreshFailed`, `readAt`). The template renders:

- the Availability control (`@switch` on the status, or a spinner, or a retryable error);
- the queue: `@if (deliveries(); as list)` → empty state or one `tal-queue-card` per delivery (`@for … track
  delivery.id`); otherwise the error state (`failed`) or a spinner (`loading`).

**Go online.** Tap → `changeAvailability('online')` → `AvailabilityStore.goOnline()`: single-flight, sends
`PUT …/online`, then always `refresh()`. It returns `null` on success or the typed `DeliveryErrorCode` of the refusal;
the page turns that into a message in its polite live region. What the screen shows next is the re-read status, never
the requested one.

**Claim.** Tap → `claim(id)`: ignored when a claim is in flight or the agent is not `Available`; otherwise
`assignDelivery({ deliveryId })`. Success → `refresh()` the Availability (now `Busy`) → `navigateByUrl('/active')`.
Failure → `isDeliveryError(error) ? error.code : Unknown` → message, then the re-reads that code calls for.

**Polling.** `createPollScheduler` (from `core/polling`) schedules the next `loadQueue()` after each read settles:
`queuePollMs` after a success, doubled (up to 60 s) after a failure. It pauses while the tab is hidden, reads at once
when the tab is visible again, and is torn down with the page.

## 3. File-by-file breakdown

### Production (`projects/delivery/src/app`)

- `core/availability/availability.store.ts` (new): root service holding the server Availability (`status`, `state`,
  `commandPending`), `refresh()`, `goOnline()`, `goOffline()`. It is in `core` because the Availability is
  cross-feature state (the root guard, the queue, and in T6 the active delivery after "Delivered"), and features never
  import each other (design "Delivery app structure"). Plain signals rather than `resource()`, because the
  commands need to sequence "command, then re-read" imperatively and report an outcome.
- `core/availability/availability-home.guard.ts` (new): the Busy-aware root redirect. A guard returning a `UrlTree`
  (constitution: guards return `UrlTree`s), on a component-less route with empty children.
- `core/polling/poll-scheduler.ts` (new): the Delivery copy of the Customer's Phase 3 scheduler (that one lives in a
  Customer feature folder; an app cannot import another app). Trimmed to what the queue needs: `settled(ok)`.
- `ui/kitchen-status-copy.ts` (new): `OrderFulfillmentStatus` → words. In the app's `ui` because T6's pickup gate
  needs the same words.
- `features/queue/availability-control.component.ts` (new): presentational (`input()`s for status, load state and
  pending; `output()`s for the commands and retry). It decides only which command the status allows.
- `features/queue/queue-card.component.ts` (new): presentational card. It names each field it shows (no object
  dumping) and projects the Claim button through `<ng-content />`, so the card knows nothing about claiming.
- `features/queue/queue.page.ts` (rewritten from the T3 placeholder): orchestrates the store, the list, polling,
  Claim and the live region.
- `app.routes.ts`: the static `redirectTo: 'queue'` becomes the guarded empty child.

### Tests

- `core/availability/root-redirect.spec.ts` (new): #33 through the real routes.
- `features/queue/queue.page.spec.ts` (new): #34–#45 through the real routes, with the generated clients as `vi.fn()`
  doubles returning the app's typed `DeliveryError`, fake timers and a stubbed `document.visibilityState`.
- `app.routes.spec.ts`, `agent-access.spec.ts`: gain `AgentStatusApiService`, `DeliveriesApiService` and
  `DELIVERY_POLL_INTERVALS` doubles (an Available agent, empty queue), because `/` and `/queue` now read the server.
  No assertion changed.

## 4. Tricky concepts and decisions

- **Re-read, never assume.** After Go online the UI does not set `Available`; it re-reads. If the server refused
  (say the agent was suspended meanwhile), the screen shows `Suspended`, which is the truth (user story 17).
- **Single-flight without trusting the DOM.** `tal-button` disables itself when `busy`, but in a zoneless app the
  re-render happens after the click handler, so two synchronous taps both reach the handler. The guard is in code:
  `claimingId() !== null` returns early. The test clicks twice in the same tick to prove it.
- **Branch on codes, not statuses.** Both refusals are 409s; only `error.code` tells them apart. An unexpected code
  (even a real one like `FulfillmentNotReady`) takes the generic path: message plus both re-reads.
- **Which re-reads.** A lost race changes the queue, not the agent → queue only. "Not available" changes what the
  agent may do → Availability only (the Claim buttons then say "Go online to claim"). Unknown → both.
- **Polling lifetime.** The scheduler registers `DestroyRef.onDestroy`, so leaving `/queue` (route change destroys the
  page) clears the timer and the `visibilitychange` listener. A poll that fires while a read is in flight is dropped
  (`loading` flag), so reads never overlap. The Availability is not polled (D14): it changes only through the agent's
  own commands or an Admin action, and every agent action re-reads it.
- **A failed poll keeps the cards.** Wiping a usable list because one poll failed would be worse than showing a
  slightly old one; a line says it could not refresh, and the backoff avoids hammering a failing API.
- **Waiting time** is display formatting of the server's `createdAt` against the time the list was read (`readAt`),
  so it updates with each poll and never invents data.
- **`aria-live`.** The notice paragraph (`role="status"`, `aria-live="polite"`) is always in the DOM; only its text
  changes, which is what screen readers announce. Buttons are 56px (`--tal-touch-target`); all spacing uses logical
  utilities.
- **Busy and "Go online to claim".** The design says Claim reads "Go online to claim" whenever the agent is not
  `Available`; a Busy agent also sees "On a delivery" with a link to the active delivery above it.
- **Not taken:** `resource()` for the queue (polling with backoff and "keep old data on failure" is clearer with
  explicit signals); promoting the poll scheduler to `shared-util` (would touch the Customer app; a candidate once T6
  confirms both shapes).

## 5. Commit trail

| Commit | Kind | What it proves |
|---|---|---|
| `64db54e` | red | `/` ignores the Availability (4 failures) |
| `8b7de4c` | green | Busy → `/active`, else `/queue` |
| `9a1e646` | red | No Availability control (6 failures) |
| `f063453` | green | Control, commands with re-read, 409 message |
| `eb27848` | red | No queue (5 failures) |
| `c1915e8` | green | Four states, cards, kitchen status words, waiting time |
| `d4ede2a` | red | No polling (3 failures; "stops when left" passes and guards leaks) |
| `1e5c482` | green | Poll scheduler: interval, hidden tab, destroy, backoff |
| `1d249e1` | red | No Claim (9 failures) |
| `6bf5228` | green | Gated, single-flight Claim with typed-code branching |

## 6. Self-check questions

1. Why does `availabilityHomeGuard` go to `/queue` when the status read fails, instead of showing an error page?
2. Two synchronous clicks on Claim: which line of code makes the second one a no-op, and why is the button's
   `disabled` attribute not enough in a zoneless app?
3. After a 409 `AgentNotAvailableException`, why is the queue not re-read, and what does the agent see on the cards?
4. What happens to the queue's timer when the agent taps History, and which Angular API makes that happen?
5. Where would you add the kitchen-status line for T6's pickup gate, and why can it not live in `features/queue`?
