# P5-T9 technical walkthrough: Phase 5 gate fixes (#52)

The Phase 5 gate review on #51 found three gaps in the Delivery Agent app. This ticket closes them before the gate
merges: Sign out from every access screen, the access-unavailable view on a 403 everywhere, and one public symbol per
file.

## 1. Domain and business intent

- **User story 3 (sign out from any screen).** A Delivery Agent, or an applicant waiting on their *Delivery Agent
  Application*, must be able to end the session from wherever they are. The agent shell already had Sign out in its
  bar. `/application` had it only in some states (pending, rejected, no application). While the page was loading,
  after an approval, after a session ended, or after a failed read, there was no way out.
- **Catalogue #32 (403 means access unavailable).** The backend decides who may use `/api/agent/*`. A 403 is its
  answer that *this account* cannot, so retrying gets the same answer and signing in again brings back the same
  account. Design D23 says to show "Access unavailable" with Sign out only. `/application` did this already. `/queue`,
  `/active` and `/history` showed "Check your connection" with a Try again button, which was wrong.
- **401 is unchanged (T4).** `SessionExpired` stays owned by the auth interceptor, which clears the session once.
- **Constitution, File & Symbol Naming: one public symbol per file.** Six files exported more than one symbol.
- The backend stays authoritative (Principle I). The UI never decides access. It only words the typed
  `DeliveryErrorCode.AccessDenied` that `deliveryErrorInterceptor` derives from the 403 (design D22).

## 2. Flow through the app

A 403 on the queue:

1. `/queue` → `authGuard` → `deliveryAccessGuard` (the token has the `DeliveryAgent` role) → lazy `QueuePage`.
2. `QueuePage` calls `AvailabilityStore.refresh()` (`GET /api/agent/status`) and `loadQueue()`
   (`GET /api/agent/deliveries/pending`) through the generated `api-delivery` services.
3. The server answers 403. The core-http ProblemDetails interceptor turns it into the transport error.
   `deliveryErrorInterceptor` maps the status to `{ code: 'AccessDenied' }`. This is the only place a raw status is
   read.
4. `isAccessDenied(error)` is true. The queue sets `queueDenied`, or the store sets `accessDenied`. The page's
   `accessDenied` computed signal turns true, the poller is stopped with `settled(false, false)`, and the template's
   first branch, `@if (accessDenied())`, renders `<tal-access-unavailable />` instead of the whole screen.
5. Sign out → `AuthStore.signOut()` → Identity end-session → `/signout-callback`.

`/active` and `/history` work the same way with their own read (`denied` load state). On `/application`, the route's
`data.signOut` makes `AccessShellComponent` put Sign out in the bar, so every state of the page has it.

## 3. File-by-file breakdown

Behaviour (items 1 and 2):

- `ui/access-unavailable.component.ts` (new): the one access-unavailable view (heading, sentence, Sign out). It lives in
  the app's `ui/` because four features use it and features never import one another. It injects `AuthStore` itself,
  so every user signs out the same way.
- `core/errors/is-access-denied.ts` (new): `isAccessDenied(error)`, so pages branch on the typed code with no
  duplicated narrowing.
- `features/queue/queue.page.ts`: a `queueDenied` signal, plus `accessDenied` = queue denied **or** the Availability
  store denied. Either read can be the one refused, and the view must replace the whole screen, the Availability
  control's own "Try again" included.
- `core/availability/availability.store.ts`: a read-only `accessDenied` signal, set from the last read. This is
  cross-feature state, so it lives in `core`.
- `features/active-delivery/active-delivery.page.ts`, `features/history/history.page.ts`: a `denied` load state and the
  wrapping `@if`. The active screen stops polling.
- `features/auth/application.page.ts`: its access-unavailable case now renders the shared component.
- `layout/access-shell.component.ts` and `app.routes.ts`: `accessRoute(…, signOut)` sets `data.signOut`. The shell
  reads it once from `ActivatedRoute` and shows a ghost `tal-button` with `ms-auto` (a logical property). Its 56px
  target comes from `.tal-button`'s `min-height: var(--tal-touch-target)`, which is 3.5rem in the operations skin.
- Tests: `agent-access.spec.ts` (Sign out on `/application` and none on the sign-in callback), plus a #32 block in
  the queue (two tests), active and history page specs.

Refactor (item 3), one public symbol per file. No behaviour or assertion changed. Only imports moved:

| Old file | Now |
|---|---|
| `core/errors/delivery-error.ts` | `DeliveryError` stays; `delivery-error-code.ts` (`DeliveryErrorCode` value + type, one name); `is-delivery-error.ts` |
| `core/availability/availability.store.ts` | `AvailabilityStore` stays; `availability-load-state.ts`; `availability-command-outcome.ts` |
| `ui/failure-report-dialog.component.ts` | component stays; `failure-report-outcome.ts`; `failure-report-dialog-data.ts` |
| `core/config/delivery-poll-intervals.ts` | `DELIVERY_POLL_INTERVALS` stays; `delivery-poll-keys.ts`; `delivery-poll-interval-values.ts` (`DeliveryPollIntervals`) |
| `delivery-error.interceptor.ts`, `customer-error.interceptor.ts` | `publicErrorTitle` moved to each app's `core/errors/public-error-title.ts` |

## 4. Tricky concepts and decisions

- **Why not a global 403 redirect?** An interceptor that navigated to `/application` on any 403 would hide which screen
  failed, would sit in `core` and need to know about routes, and would loop if `/application` itself got a 403. Each
  page already owns its four view states, so the 403 becomes a fifth state there, rendered by one shared view.
- **Stop polling on 403.** The next poll would only flash the spinner and ask for the same refusal.
  `settled(false, false)` stops the scheduler. Leaving the screen destroys it, as before.
- **Sign out in the shell, not in every page state.** Adding a button to each `/application` case would duplicate it
  and change existing assertions (the session-ended state asserts exactly `['Sign in again']` inside the page). The
  bar is always there. On states that already had a page Sign out (rejected, no application, access unavailable),
  there are now two entry points, which is acceptable for a page whose purpose is to let the person leave.
- **No Sign out on the callbacks.** There is no session yet on the sign-in callback, and the sign-out callback is the
  end of one.
- **`const` + `type` with the same name** (`DeliveryErrorCode`) is one public symbol: the type is derived from the
  value and they are imported together.

## 5. Commit trail

1. `test(delivery): expect Sign out on /application and the access-unavailable view on 403`: red. Five tests failed
   for the expected reasons (no header Sign out, generic error shown).
2. `feat(delivery): Sign out on every /application state and access-unavailable on 403`: green. All 165 Delivery tests
   pass.
3. `refactor: one public symbol per file`: the moves listed above. Every suite stays green and no assertion was
   changed.
4. `docs(learning): add the P5-T9 walkthrough`: this file.

## 6. Self-check questions

1. Why does the queue look at two sources to decide it is access-denied, while history looks at one?
2. Where is the HTTP status 403 turned into `AccessDenied`, and why there only?
3. What would go wrong if the access-unavailable view offered Try again, or started a sign-in by itself?
4. Why is the shared view in the app's `ui/` and not in `@talabat/shared-ui`?
5. Why does a 401 not show this view?
