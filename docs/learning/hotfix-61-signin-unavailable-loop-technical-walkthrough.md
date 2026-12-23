# Hotfix #61: the sign-in loop when Identity cannot be reached (technical walkthrough)

Issue: [engakhattab/talabat-frontend#61](https://github.com/engakhattab/talabat-frontend/issues/61).
Scope: `core-auth` (one new app option and the guard) and the Delivery Agent app (one new screen). The Customer app
behaves as before.

## 1. Domain and business intent

No business rule changes here. This is the **sign-in** plumbing in front of every screen a **Delivery Agent** uses.
The rules in play:

- **Sign-in happens only on `Talabat.Identity`** (Authorization Code + PKCE, constitution VI). The app has no login form
  of its own, so when Identity cannot be reached the app cannot sign anyone in. It can only say so.
- **Tokens stay in memory only.** Every page load starts signed out and first tries a silent session restore (D12).
- **`authGuard` runs before the app's own guards** and answers with a `UrlTree`, "to prevent navigation loops"
  (constitution IV). This bug shows that a `UrlTree` alone does not prevent a loop.
- The Delivery routes come from design decision **D18**. This change adds one: `/signin-unavailable`.

The bug: with Identity stopped, opening `/queue` showed a blank page, and the app asked for Identity's discovery document
about 10 times in 12 seconds, without end.

What the fix promises:

1. One navigation, or one press of **Try again**, makes one sign-in attempt. Nothing retries by itself.
2. The person ends on a screen that says sign-in is not available and lets them try again.
3. A new app cannot forget to decide where that is.

## 2. Flow through the app

`authGuard` used one setting, `fallbackUrl`, for two different jobs:

| Job | Customer | Delivery |
|---|---|---|
| Default return URL when the requested one is unsafe | `/restaurants` | `/queue` |
| Where to go when sign-in cannot start | `/restaurants` (public) | `/queue` (**behind `authGuard`**) |

For the Customer both jobs have the same answer. For Delivery the second answer was wrong:

```
/queue → authGuard → initialize() → signed out → signIn('/queue') → discovery fails → rejects
       → UrlTree('/queue') → the router starts a new navigation → authGuard → signIn('/queue') → fails → …
```

After the fix the two jobs have two settings:

```
/history → authGuard → signIn('/history') → fails; AuthStore records error 'signin_failed'
         → UrlTree('/signin-unavailable')
         → signinUnavailableGuard: a failure is recorded → true
         → AccessShellComponent + SigninUnavailablePage: "Sign-in is not available" [Try again]

Try again → AuthStore.signIn('/queue') → fails  → still on the screen, the button is ready again
                                       → works  → the browser leaves for Identity
```

A refresh or the Back button opens `/signin-unavailable` in a fresh app that has no recorded failure:

```
/signin-unavailable → signinUnavailableGuard: no failure → UrlTree('/queue')
                    → authGuard → signed in?          → the queue
                                → Identity answers?   → sign-in
                                → still unreachable?  → back on the screen, after one attempt
```

No API is called on any of these paths: without a token there is nothing to ask the Delivery API.

## 3. File-by-file breakdown

**`core-auth` (domain-neutral: it learns a URL from the app, never a route name of its own)**

- `auth-app-options.ts`: the new **required** `signInUnavailableUrl`. The comment states the one rule that matters: the
  route must not be behind `authGuard`.
- `auth.guard.ts`: both failure branches (a sign-in that rejects, and `initialization_failed`) now leave for
  `signInUnavailableUrl`. The branch for a guard on a callback route still uses `fallbackUrl`.
- `auth.guard.spec.ts`: two typed option sets, one with a public fallback and one with a guarded fallback, and two new
  tests for the guarded one. The old tests keep their assertions.
- `auth.interceptor.spec.ts`: the typed fixture gets the new field, because it no longer compiled without it.

**Customer**

- `core/auth/customer-auth-options.ts`: `signInUnavailableUrl: '/restaurants'`, the same place as before.
- `features/auth/generated-client-auth.integration.spec.ts`: the exact check of the options now includes the new field.

**Delivery**

- `core/auth/delivery-auth-options.ts`: `signInUnavailableUrl: '/signin-unavailable'`.
- `core/auth/signin-unavailable.guard.ts`: opens the screen only while its message is true. It lives in the app because
  the decision is about this app's routes.
- `features/auth/signin-unavailable.page.ts`: the screen. It is lazy-loaded like every page and holds no state of its
  own: `AuthStore.busy()` drives the button.
- `app.routes.ts`: the route, inside the **access shell** (brand bar, no bottom navigation, no Sign out), next to the
  two callbacks.
- `features/auth/signin-unavailable.spec.ts`: the seam is the real router. Routes, guards and `AuthStore` are real;
  only the Identity adapter and the generated client are doubles.

## 4. Tricky concepts and decisions

- **Why a required option, not an optional one.** With an optional setting that defaults to `fallbackUrl`, the next app
  with a guarded home route (Phase 7, the Restaurant Owner app) would get the same loop, silently. A required field turns
  a runtime loop into a compile error. The price is one more line in the Customer's options and in a few fixtures.
- **Why not make `/queue` public, or change `fallbackUrl`?** `fallbackUrl` is also the default return URL after sign-in.
  Pointing it at an error screen would send people there after a *successful* sign-in.
- **Why not reuse `/signin-callback`, which already has a failure state?** That page completes a sign-in as soon as it
  opens. Without a `code` in the URL it would fail, clear the session and say "The response could not be verified", which
  is a different problem. `AuthStore` also remembers the callback result, so the page would stay failed.
- **Why the screen has its own guard.** Without it, a refresh would keep showing "Sign-in is not available" after
  Identity came back, even to a signed-in agent. A refresh is what most people try first, so it should count as a retry.
- **Why the two guards do not loop with each other.** `signinUnavailableGuard` sends people to `/queue` only when no
  failure is recorded. `authGuard` sends people to the screen only after `AuthStore` recorded one. The two conditions
  cannot both hold.
- **It waits for `auth.initialize()`.** The router starts guards without waiting for the session restore (#58). Only
  after the restore is it known whether there is a failure or a signed-in agent.
- **Testing a loop without hanging.** A redirect loop between guards can run entirely in microtasks, so a test timeout
  never gets a turn and the runner freezes. The spec counts `NavigationStart` events and, at the 10th, replaces the
  routes with a single unguarded one. The loop then ends and the assertion reports the real number: 10 sign-ins
  instead of 1.
- **Two requests per page load are correct.** With Identity stopped, one load asks for the discovery document twice:
  once for the silent restore and once for the sign-in. **Try again** asks once.
- **Accessibility.** The app-level banner is `role="alert"`. It disappears when an attempt starts and returns when it
  fails, so a screen reader announces a failed retry although the page itself does not change. The button is 64px high
  (the Delivery minimum is 56px), and there is no horizontal scroll at 320, 768 and 1280px.

Limits, on purpose:

- **Try again signs in to `/queue`, not to the screen first asked for.** This matches the other sign-in buttons in the
  Delivery app. Keeping the target would mean passing it through `core-auth` to the screen.
- **The page stays blank until the first attempt has failed.** That is a few seconds when the connection is refused.
  Guards run before anything renders; this was already so.
- **An Identity that accepts the connection but never answers is not covered.** `oidc-client-ts` has no request timeout
  unless `requestTimeoutInSeconds` is set, and we do not set it, so the guard would keep waiting. It does not loop.

## 5. Commit trail

1. `test(delivery): reproduce the sign-in loop when Identity cannot be reached (#61)`: red. All five URLs (`/queue`,
   `/active`, `/history`, `/`, `/application`) make 10 sign-ins, stopped only by the test's limit.
2. `fix(core-auth): stop the loop when sign-in cannot start (#61)`: green. The option, the guard, both apps' settings and
   the Delivery screen.
3. `test(delivery): cover the retry and a refresh of the sign-in-unavailable screen (#61)`: the retry tests pass; the
   three tests that open the screen directly are red.
4. `fix(delivery): retry sign-in when the unavailable screen is refreshed (#61)`: green. The screen's guard.
5. `docs(delivery): ...`: one comment made exact.
6. `docs(learning): ...`: this walkthrough.

## 6. Self-check questions

1. `authGuard` always returned a `UrlTree`, as the constitution asks. Why did it still loop?
2. Why did the Customer app never show this bug, although it uses the same guard?
3. What would happen if `signInUnavailableUrl` were optional and the Restaurant Owner app forgot it?
4. Follow a refresh on `/signin-unavailable` with Identity still down. How many sign-in attempts happen, and which guard
   stops the next one?
5. Why does the test replace the routes at the 10th navigation instead of relying on a test timeout?
