# Hotfix #56: the cart request loop (technical walkthrough)

Issue: [engakhattab/talabat-frontend#56](https://github.com/engakhattab/talabat-frontend/issues/56).
Scope: the Customer app only. Two root stores were changed: `CartStore` (`features/cart`) and `ProfileStore`
(`core/profile`).

## 1. Domain and business intent

No business rule changes here. The terms involved are the customer's **Cart** (`GET /api/me/cart`) and the customer
**profile** (`GET /api/me/profile`, where a 404 `ProfileNotCreated` is the single "no profile" signal). Both are
protected by the bearer token on `/api/me`. The backend decides who may read them. A signed-in Identity user who is
not a customer, such as a Delivery Agent applicant, gets **403**. The UI only reflects that answer and must not argue
with it.

The bug: with such a session, the Customer app sent `GET /api/me/cart` about **190 times a second**, and more than
5,000 requests were observed. Any repeated failure (403, 500, API down) triggered the same loop. `ProfileStore` had
the same flaw for `GET /api/me/profile`.

What the fix promises:

1. A store loads **once** when the user signs in, and resets when they sign out.
2. A failed load ends in the `error` state (the view shows its error state and a retry button). Only a **user action**
   or an **auth change** starts another request. The store's own state never does.

## 2. Flow through the app

Each store loads itself from an `effect` in its constructor, because both are `providedIn: 'root'` and the cart badge
and the guards need them before any page asks for them:

```
AuthStore.isAuthenticated() ──► effect ──► CartStore.loadCart() ──► reload()
                                                                     reads statusState()   ◄── tracked! (before the fix)
                                                                     statusState.set('loading')
                                                                     await CartApiService.getCart()
                                                                       → interceptors (correlation id, bearer on /api/me,
                                                                         ProblemDetails → AppError)
                                                                       → 403
                                                                     statusState.set('error')
```

An Angular `effect` re-runs when **any signal it read during its last run** changes, and that includes signals read
inside functions it calls. Everything an async function does **before its first `await`** runs synchronously inside
the effect's run, so those reads count. `reload()` reads `this.statusState()` at the top (to decide whether to show
`loading`), so the effect depended on `statusState`:

```
loading → error  ⇒ effect re-runs ⇒ reload() ⇒ loading → error ⇒ effect re-runs ⇒ …
```

On success the same chain ran twice more (`uninitialized → loading` and `loading → loaded` each changed a tracked
value). The test measured 3 requests instead of 1.

`ProfileStore.ensureLoaded()` is similar. When `auth.user()` is already set it skips its `await auth.initialize()`.
It then reads `subjectState()` and `state()` synchronously, so the effect tracked `state`. An `error` state is
neither `loaded`, `missing` nor `loading` with a request in flight, so each re-run fell through to `runProbe()`.

After the fix the effect reads auth state only. The work runs inside `untracked(...)`, so nothing it reads becomes a
dependency:

```ts
effect(() => {
  const isAuthenticated = this.auth.isAuthenticated();
  untracked(() => {
    if (isAuthenticated) void this.loadCart();
    else this.reset();
  });
});
```

The read side does not change. Pages and the cart entry bar still read `status()`, `cart()`, `error()` and `notice()`
and render the loading, error, empty and data states. The cart page's retry button still calls `reload()` directly, and the cart page, `checkoutGuard` and
`CheckoutStore` still call `loadCart()` outside any effect.

## 3. File-by-file breakdown

- `talabat-web/projects/customer/src/app/features/cart/cart.store.ts`: the constructor effect now reads only
  `auth.isAuthenticated()` and wraps `loadCart()` / `reset()` in `untracked`. The fix belongs in the store because
  the store owns its loading lifecycle. Components and the `CartEntryCoordinator` only read its signals or call its
  methods.
- `talabat-web/projects/customer/src/app/features/cart/cart.store.spec.ts`: new `sign-in load effect (#56)` block.
  The seam is the public `CartStore` through `TestBed`, with an `AuthStore` double and a `getCart` spy. One test
  checks that a persistent 403 makes exactly one request and ends in the `error` state. The other checks that a
  successful load makes exactly one request.
- `talabat-web/projects/customer/src/app/core/profile/profile.store.ts`: the same `untracked` fix. The effect also
  reads a new private `authSubject` computed (`auth.user()?.subject ?? null`). Before the fix it tracked
  `auth.user()` indirectly through `ensureLoaded()`, so switching accounts without signing out re-probed the profile.
  Tracking the subject keeps that behaviour on purpose. Because it is a `computed`, a new user object for the **same**
  subject (for example after a token refresh) compares equal and does not re-run the effect. The store stays in
  `core/` because guards depend on it.
- `talabat-web/projects/customer/src/app/core/profile/profile.store.spec.ts`: new `sign-in load effect (#56)` block.
  One test checks that a persistent 403 makes exactly one probe. A regression guard checks that a successful load
  makes one probe.

## 4. Tricky concepts and decisions

- **Async functions leak dependencies.** `effect(() => void this.load())` looks like it reads nothing, but the code
  that runs synchronously up to the first `await` executes inside the effect's reactive context. Any signal read
  there becomes a dependency. The loop needed no write to an auth signal at all.
- **Writes are not the problem; reads are.** Angular allows signal writes inside effects. The loop came from the
  effect *reading* the state it also *changed*. `untracked` is the precise tool: the work still runs synchronously, so
  `loading` is visible right away, but it adds no dependencies. The order details page already uses this pattern.
- **Why not `allowSignalWrites`, `resource()` or `rxResource`?** `allowSignalWrites` is deprecated (effects may write by
  default) and never affected reads anyway. A `resource` keyed on auth state would also fix it, but it would replace the store's hand-written
  generation counter, mutation queue and notice handling, which is a much larger change for a hotfix.
  `untracked` keeps every existing behaviour.
- **Why the tests flush several times.** `TestBed.flushEffects()` runs effects once. A loop only shows up after the
  async load settles and the effect gets scheduled again. Each round flushes effects and then yields to a macrotask
  (`setTimeout 0`), so the `firstValueFrom` promise chain finishes. Five rounds turned the bug into 10 cart requests
  and 5 profile probes. After the fix both are 1. The tests set `getCart` / `getProfile` with `mockImplementation`
  so each call gets a fresh error observable.
- **No retry storm by design.** After an error the store waits. The user retries from the error state, or an auth
  change triggers the next load. Automatic backoff was not added, because the issue asks for one request, not a
  slower loop.
- **Zoneless.** No zone.js means no change detection on every request. Here that did not stop the loop, because
  effects run on their own scheduler, but it makes the request count the only visible symptom.

## 5. Commit trail

1. `test(customer): reproduce the cart request loop (#56)`: red. Persistent 403 gives 10 calls instead of 1; success
   gives 3 calls instead of 1.
2. `fix(customer): stop the cart request loop on a failing load (#56)`: green. Cart effect is untracked.
3. `test(customer): reproduce the profile probe loop (#56)`: red. Persistent 403 gives 5 probes instead of 1 (the
   success guard already passed).
4. `fix(customer): stop the profile probe loop on a failing load (#56)`: green. Profile effect tracks only auth state
   and the subject.
5. `docs(learning): ...`: this walkthrough.

## 6. Self-check questions

1. Why did `effect(() => { if (auth.isAuthenticated()) void this.loadCart(); })` depend on `statusState`, even though
   the effect body never mentions it?
2. If `reload()` read `statusState` only *after* its first `await`, would the loop still happen? Why is relying on
   that fragile?
3. What does `untracked` change and what does it not? Is `loading` still set synchronously?
4. Why does `ProfileStore` track `authSubject` as a `computed` instead of reading `auth.user()` directly in the effect?
5. Write a test that would catch the same bug in a new store that loads itself from an effect.
