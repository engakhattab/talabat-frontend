# P5-T6: The active delivery lifecycle

Ticket: [#35](https://github.com/engakhattab/talabat-frontend/issues/35) · Design:
`specs/007-delivery-agent-app/design.md` (D7, D8, D15, D16, D17, D22, the UI action matrix; test catalogue T6 #46–#61)
· ADR: `docs/adr/0002-delivery-app-foundations.md`.

## 1. Domain and business intent

Glossary terms (backend `CONTEXT.md`): a **Delivery** is the agent's job of carrying one order. After a **Claim** it is
`Assigned`; the agent records **arrival** (`ArrivedAtRestaurant`), the **Pickup** (`PickedUp`, the *Hand-over* from
the kitchen), leaving for the customer (`OutForDelivery`) and the drop-off (`Delivered`). Before pickup the agent may
**Release** it (back to `PendingAssignment` for another agent); after pickup they may report a **Delivery Failure** with
a **Reason Code**. The kitchen's progress is the **Order Fulfillment** status (`Preparing`, `ReadyForPickup`, …).

| Part | Decision | Who enforces it |
|---|---|---|
| Loading, retryable error, "No active delivery" (with a link to the queue) and data states | #46 | The backend answers 404 `DeliveryNotFound` when the agent has none |
| Restaurant and pickup address, drop-off address, customer phone as a `tel:` link, step in words | D7, #47 | **The backend** returns those fields only after a claim |
| One 64px primary action per status (the action matrix) | #48–#53 | **The backend** enforces the strict lifecycle (`InvalidDeliveryStatusTransitionException`) |
| "Picked up" disabled with the kitchen status until `ReadyForPickup`; a 409 `FulfillmentNotReady` re-reads | D16, #49–#51 | **The backend** refuses a pickup before the kitchen is ready; the UI gate is only an affordance |
| Release only in `Assigned`/`ArrivedAtRestaurant`, confirmed, no reason | D17, #56 | **The backend** refuses a release after pickup |
| Failure only in `PickedUp`/`OutForDelivery`, four reason codes, note required for `Other`, ≤ 500 characters | D8, D17, #57 | **The backend** (BR-FUL-009, `FulfillmentReasons.Validate`) refuses anything else with a 400 validation code |
| A validation refusal keeps the agent's text | D8, #58 | The UI keeps it; the backend's verdict wins |
| Every action single-flight, re-read afterwards, never retried | #54, #61 | The UI never changes the status by itself |
| Delivered/Released/Failed → Availability re-read → queue with a message | #55 | **The backend** makes the agent Available again |
| Polling every `activeDeliveryPollMs` (10 s); stop on leaving, hidden tab, terminal state | D15, #60 | — |
| Any other or unknown status: read-only with Reload | #59 | — |

No backend change was needed. One contract note for the owner: the Delivery OpenAPI document lists no 400 response on
`POST {id}/fail`, although the API sends one for the four validation codes. That is documentation only (the client and
the error mapper do not depend on the status), so T6 did not stop for it.

## 2. Flow through the app

**Opening `/active`.** The shell's guards (T4) run, then the lazy `ActiveDeliveryPage`. Its constructor calls
`load()`, which calls the generated `DeliveriesApiService.getActiveDelivery()` → interceptors (correlation id, bearer
token on the exact Delivery origin + `/api/agent`, ProblemDetails → `deliveryErrorInterceptor`) → `GET
/api/agent/deliveries/active`. Back come either an `ActiveDeliveryResponse` (stored in the `delivery` signal) or a
typed `DeliveryError`: `DeliveryNotFound` → `loadState = 'none'` (an empty state, not an error); anything else →
`'failed'` (the retryable error, or, when a delivery is already shown, a "couldn't refresh" line above it).

**The template** derives everything with `computed`: `statusText` (`DELIVERY_STATUS_COPY`), `step` (the action
matrix: action, label, enabled), `secondary` (`'release' | 'fail' | null`), `kitchenStatus` (`KITCHEN_STATUS_COPY`
from T5) and the two address lines.

**A forward step** (`advance(action)`): if `pending()` is set, return (single-flight); otherwise set it, which
disables every button and shows the primary one busy. Run the matching generated command (`arrivedAtRestaurant`,
`pickUpOrder`, `outForDelivery`, `deliverOrder`). On success of `deliverOrder` → `leaveForQueue('Delivered…')`.
Otherwise, on any outcome, `reload()` (wait out an in-flight poll, then read again), clear `pending`, and focus the
step heading in `afterNextRender`. A refusal writes a message from the typed code into the polite live region.

**Release**: `confirmRelease()` opens `ReleaseDialogComponent` via `DialogService.openModal` with `autoFocus:
'marked'` (the "Keep the delivery" button). Only `closed === true` runs `release()` → `releaseDelivery` → on success
`leaveForQueue('Released…')`, on refusal message + re-read.

**Failure**: `reportFailure()` opens `FailureReportDialogComponent` (app `ui/`) with `data.submit = (body) =>
this.fail(body)`. The dialog validates locally (Signal Forms), then awaits `submit`. `fail()` returns an outcome: `{
kind: 'close' }` after success (it has already left for the queue) or after a state-moved refusal (it has re-read and
written the page message), or `{ kind: 'keep', message }` for a validation refusal, a network failure or an unknown
error, so the dialog stays open with the radio and the note untouched.

**Leaving for the queue** (`leaveForQueue`): `await AvailabilityStore.refresh()` (the server made the agent
Available), `QueueNoticeStore.leave(message)`, `router.navigateByUrl('/queue')`. `QueuePage` initialises its `notice`
signal with `QueueNoticeStore.take()`, so the message appears once in its live region.

**Polling**: `createPollScheduler({ intervalMs: activeDeliveryPollMs, poll: () => void this.load() })`. Every read
ends with `poller.settled(ok, keepPolling)`, where `keepPolling = !ok || step() !== null`.

## 3. File-by-file breakdown

| File | What and why |
|---|---|
| `projects/delivery/src/app/core/errors/delivery-error.ts` | Adds the four `Reason*` validation codes to the typed union (D22). It lives in the app's `core` because only the Delivery app knows these wire codes; `core-http` carries them as untrusted strings. |
| `.../core/errors/delivery-error.interceptor.spec.ts` | One new `it.each` proving the four codes keep their backend detail instead of degrading to `Unknown`. |
| `.../core/polling/poll-scheduler.ts` | `settled(ok, keepPolling = true)`: the owner can stop polling when there is nothing to watch. The queue still calls `settled(ok)`, so its behaviour is unchanged. |
| `.../core/notices/queue-notice.store.ts` (new) | A root, one-shot message hand-off from the active delivery screen to the queue. Cross-feature state belongs in `core` because features never import each other. A plain field, not a signal: it is read once at construction. |
| `.../features/active-delivery/active-delivery.page.ts` | The page: reads, action matrix, commands, dialogs, polling. It owns its state in signals (no store class: nothing else reads it). |
| `.../features/active-delivery/delivery-status-copy.ts` (new) | `DeliveryStatus` → words. Feature-local: only this screen shows a delivery step today (T7 history will need its own copy or a move to `ui/`). |
| `.../features/active-delivery/release-dialog.component.ts` (new) | The release confirmation. Feature-local and presentational (closes with `true`/`false`). |
| `.../ui/failure-report-dialog.component.ts` (new) | The reason dialog. The design places "Delivery-only compositions such as the reason dialog" in the app's `ui`. It knows nothing about HTTP: the page passes `submit`, the dialog shows the outcome. |
| `.../features/queue/queue.page.ts` | `notice` starts from `QueueNoticeStore.take()`. |
| `.../features/active-delivery/active-delivery.page.spec.ts` (new) | 52 route-level tests (seam 1): states, details, matrix, actions, Delivered, release, failure dialog, polling. |
| `app.routes.spec.ts`, `agent-access.spec.ts`, `core/availability/root-redirect.spec.ts` | Their `DeliveriesApiService` double gains `getActiveDelivery: () => NEVER`, since `/active` now reads the server. |

## 4. Tricky concepts and decisions

- **One read at a time, but a fresh read after a command.** `load()` joins an in-flight read (`inflight ??=`), so a
  poll and "Try again" never overlap. After a command that is not enough: a poll that started *before* the command can
  return the old state. `reload()` therefore awaits the in-flight read and then starts a new one.
- **No silent retry.** A network failure during a step might mean the server *did* record it. Retrying could double a
  step, so the screen re-reads instead and tells the agent to check before trying again (#61). The failure dialog
  likewise never resends by itself.
- **Branch on the typed code only.** `FulfillmentNotReady` → kitchen message; the four state-moved codes
  (`InvalidDeliveryStatusTransitionException`, `DeliveryTerminalStateException`, `DeliveryNotAssignedException`,
  `ConcurrencyConflict`) → "this delivery changed"; `isNetworkError` → "could not reach the server". The status number
  and the message text are never read.
- **Why the pickup gate is not authoritative.** The kitchen may become ready between two polls; the button stays off
  until the next read. Conversely, a stale "ready" may let the agent tap and get a 409 `FulfillmentNotReady`, which
  re-reads and shows the kitchen line (#51). The backend decides either way.
- **Stop polling when there is nothing to watch.** At a terminal or unknown status, or with no active delivery, polling
  stops (`settled(ok, false)`); Reload / Try again read again and resume it if a step appears. A failed read keeps
  polling with the scheduler's backoff (10 s, 20 s, … up to 60 s). Hidden tab and destroy come from the T5 scheduler.
- **Zoneless rendering and fake timers in tests.** The zoneless scheduler schedules change detection with a timer;
  with Vitest's fake `setTimeout`, `fixture.whenStable()` waits forever. The spec's `settle()` flushes timers and calls
  `detectChanges()` under fake timers, and uses `whenStable()` otherwise.
- **Focus management.** After a step the pressed button is replaced (new label) or disabled, and focus would fall to
  `body`. Focus moves to the step heading (`tabindex="-1"`) in `afterNextRender`, so keyboard and screen-reader users
  land on the new state. Messages go to one `role="status"` `aria-live="polite"` region that is always in the DOM.
- **Destructive actions are confirmed and kept apart.** Release and failure sit in their own section after the details,
  never next to the 64px primary action, and never together (D17). Release has a dialog whose focused default is the
  safe choice; failure needs a reason. Delivered has no confirmation dialog: it is the expected next step, the
  confirmation is the "Delivered" message on the queue (#55).
- **Local validation spares a round trip; the server decides.** The dialog checks reason, `Other` note and 500
  characters (trimmed, as the backend counts), but a 400 with a `Reason*` code still shows the backend's detail and
  keeps the text (#58).
- **Not taken:** a confirmation dialog for Delivered; a separate store class for the page (nothing outside the page
  reads its state); passing the queue message through router `state` (it would couple the queue to the navigation
  object; a tiny `core` store is easier to test and to reason about).

## 5. Commit trail

| Commit | Proves |
|---|---|
| `1b96dbb` test / `063b1c7` feat | The four reason validation codes are typed Delivery codes (#57–#58 prerequisite). |
| `b0be771` test / `6f3ec7f` feat | States and details (#46–#47); route specs gain the active double. |
| `b3adaec` test / `f7dd621` feat | The action matrix, pickup gate, separated secondaries, read-only fallback (#48–#50, #52–#53, #59). |
| `d2a33e4` test / `a4c2487` feat | Single-flight steps with re-read and focus; `FulfillmentNotReady`; state-moved refusals; no retry (#51, #54, #61). |
| `7ee86e3` test / `579e023` feat | Delivered → Availability re-read → queue message (#55). |
| `5ab2aa6` test / `8f96be8` feat | Release confirmation (#56). |
| `437d7d4` test / `d5c3726` feat | Failure dialog and validation refusals (#57–#58). |
| `e6b893e` test / `e39124e` feat | Polling with stop conditions and backoff (#60). |

Each test commit was run and seen failing on assertions before its implementation commit.

## 6. Self-check questions

1. Why does `reload()` wait for an in-flight read before reading again, instead of just calling `load()`?
2. A network error hits `pickUpOrder`. Why must the screen not retry, and what does it do instead?
3. Which outcomes keep the failure dialog open, which close it, and why does a `DeliveryTerminalStateException` close it?
4. The kitchen becomes ready one second after a poll. What does the agent see, and what happens if they somehow tap
   "Picked up" before the next poll?
5. Why does the "Delivered" message travel through `QueueNoticeStore` in `core` rather than through an import from the
   queue feature?
