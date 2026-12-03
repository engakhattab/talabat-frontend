# T7 — Customer cancel while Placed, with reason codes

Phase 3 (M1, Customer order tracking) · GitHub issue #12 · spec `specs/006-customer-order-tracking/design.md` D15.

## 1. Domain and business intent

- **Customer Order Status**: the customer may cancel only while it is `Placed`. The backend's cancellation matrix
  (backend `011-order-lifecycle` D7) is the real rule; the UI only *hides* the button for other statuses (UI gating).
- **Reason Codes** (backend D13): the customer may pick `ChangedMind`, `OrderedByMistake` or `Other`, or "Prefer not to
  say", which sends `reasonCode: null` — no invented code. `Other` needs a note of at most 500 characters. The backend
  validates this too; the form just stops a request that would certainly fail.
- **Races**: the restaurant may accept while the dialog is open. Two backend 409 codes cover it:
  `OrderNoLongerCancellable` (status already moved) and `ConcurrencyConflict` (the RowVersion race with accept). The UI
  never guesses which one won: it refetches and lets the fresh status decide (D15).
- `AppErrorCode` gains `OrderNoLongerCancellable` and `ConcurrencyConflict`; features branch on these, never on 409.

## 2. Flow through the app

`/orders/:orderId` (lazy orders routes, `authGuard` → `profileGuard`) → `OrderDetailsPage`.

1. The page loads the order and polls every `orderStatusPollMs` (T6). While `status === Placed` it renders a
   secondary "Cancel order" button.
2. Click → `DialogService.openModal(CancelOrderDialogComponent, { data: { status, submit } })`. `status` is a
   `computed` over the page's order signal, so **polling keeps feeding the dialog** — nothing is paused.
3. The dialog builds a `CancelOrderRequest` and calls `submit`. The page calls the generated
   `OrdersApiService.cancelOrder` (`POST /api/me/orders/{id}/cancel`) → correlation-id and bearer interceptors →
   backend. On failure `problemDetailsInterceptor` turns the ProblemDetails `errorCode` into a typed `AppError`.
4. The page returns an outcome:
   - success → refetch (`load(id, 'poll')`, no loading flicker) → `'cancelled'` → the dialog closes; the order is now
     `Cancelled`, so the T6 card ("You cancelled this order") shows and polling stops (terminal).
   - `OrderNoLongerCancellable` / `ConcurrencyConflict` → refetch → `'refetched'`. If the order is still `Placed`, confirm
     is enabled again (retry); otherwise the dialog's `placed()` is false and it shows "The restaurant already accepted
     your order — it can't be cancelled now" with confirm disabled.
   - anything else → `'failed'` → generic alert inside the dialog, which stays open.

## 3. File-by-file breakdown

- `projects/core-http/src/lib/app-error.ts` — two new `AppErrorCode` members, and an `isAppError` type guard so a
  feature narrows an unknown rejection instead of casting it (`AppError` is an interface, so `instanceof` cannot work). The interceptor maps any `errorCode`
  that is a key of `AppErrorCode`, so adding the key is the whole mapping. `core-http` stays domain-neutral: these are
  just the wire values the backend emits.
- `projects/shared-ui/src/lib/dialog/dialog.service.ts` — optional `autoFocus: 'first-heading' | 'marked'`. `marked`
  focuses the button tagged `data-autofocus` (a native button or the inner button of a `tal-button`). A named mode
  instead of a free selector means a typo is a compile error. `openModal` and `openSheet` now share one private
  `open()`, so a new option is one edit. Domain-free: any dialog can choose its initial focus.
- `features/orders/components/cancel-order-dialog.component.ts` — new presentational dialog. Signal Forms model
  `{ reason, note }`; `validate` makes the note required only for `Other`, `maxLength` caps it at 500. It owns only UI
  state (`submitting`, `failed`, `attempted`); it does not call the API — the page does, through the `submit` callback,
  so the page stays the single owner of the order and its refetch.
- `features/orders/pages/order-details.page.ts` — the "Cancel order" button, `openCancel()`, and `cancel()` which maps
  the backend outcome to `'cancelled' | 'refetched' | 'failed'`.
- `order-details.page.spec.ts` — tests 53–62; `problem-details.interceptor.spec.ts` — test 63.

## 4. Tricky concepts and decisions

- **Why the dialog gets a status signal, not a value**: a value would freeze at open time. A signal means the T6 poll
  updates the dialog through zoneless change detection, which is exactly the "accepted while the dialog is open" case
  (test 61).
- **Refetch, don't interpret 409s**: both codes could mean "still Placed, try again" or "accepted". Only fresh data
  decides; this keeps the backend authoritative.
- **No double submit**: `submitting` disables the fieldset and sets `busy` on the confirm button (spinner,
  `aria-busy`), and `confirm()` returns early while submitting.
- **Validation without nagging**: no message on open. The note error shows after a submit attempt, or as soon as the
  note goes over 500. The counter is `aria-live="polite"`.
- **Focus**: "Keep order" is the safe default, so it receives initial focus. CDK's `first-tabbable` relies on layout
  (fails in jsdom and is fragile), so the dialog marks the button with `data-autofocus` and opens with
  `autoFocus: 'marked'`. The CDK dialog traps focus, closes on
  Escape and restores focus to the "Cancel order" button.
- **Retry hint**: when a 409 refetch finds the order still `Placed`, the dialog says "Your order changed while you
  were cancelling. Please try again." so the customer knows the first attempt did not go through.
- **Touch targets**: each radio row uses `min-h-(--tal-touch-target)` (the 42px token); buttons use `.tal-button` (≥ 42px).
- Not taken: pausing polling while the dialog is open (spec rejects it); cancel on the order list (rejected).

## 5. Commit trail

- `test(orders): add failing T7 customer cancel tests 53-63` — red: the customer suite does not compile (new error
  codes missing) and the interceptor test fails.
- `feat(orders): let the customer cancel a Placed order with a reason code` — green: all 298 customer tests and every
  library suite pass; production build and bundle audit pass.
- `docs(learning): add the T7 technical walkthrough` — this file.
- `refactor(orders): address T7 review findings` — type guard, destructive button, `tal-button` for Keep order,
  touch-target token, shared dialog `open()`, retry hint; tests still green.

## 6. Self-check questions

1. Why does the dialog receive `status` as a `Signal` rather than a plain `CustomerOrderStatus`?
2. After a `ConcurrencyConflict`, what decides whether the customer can retry?
3. What does "Prefer not to say" send, and why not a new reason code?
4. Where does the API call live — dialog or page — and what would break if it moved into the dialog?
5. Why does the UI hide the button for non-`Placed` orders if the backend enforces the rule anyway?
