# P5-T4: agent sign-in, the access guard and the Delivery Agent Application states

Ticket: [#33](https://github.com/engakhattab/talabat-frontend/issues/33) · Design:
`specs/007-delivery-agent-app/design.md` (D3, D18, D22, D23; test catalogue T4 #23–#32) · ADR:
`docs/adr/0002-delivery-app-foundations.md` (decision 2: app-neutral `core-*`, each app owns its error union).

## 1. Domain and business intent

Glossary terms (backend `CONTEXT.md`): a **Delivery Agent** is a person whose Identity account holds the
`DeliveryAgent` role. A **Delivery Agent Application** is a person's request to become one; it is pending until an
Admin approves or rejects it. Registration happens on the Identity register page, never in this app (D3).

What T4 delivers:

| Part | Decision | Who enforces it |
|---|---|---|
| Sign-in through Identity, code + PKCE, no login form in the app | Constitution (auth), user story 1 | Identity; `core-auth` drives the redirect |
| After sign-in the agent returns to the screen they asked for | User story 2, catalogue #23 | `authGuard` + `safeReturnUrl` (core-auth) |
| Sign out from any screen | User story 3 | Identity ends the session; the shell offers the button |
| Agent screens need the `DeliveryAgent` role; a person without it goes to `/application` | D18, catalogue #24–#25 | **The backend** (`DeliveryAgentAccess` policy: role + `delivery.api` scope). The guard only routes |
| `/application` words the real status: pending (no time promised), rejected, approved-but-token-lacks-role, none | D23, catalogue #26–#30 | **The backend** decides the status; the UI only reflects it |
| A 401 clears the session once; a 403 shows "access unavailable"; neither starts a sign-in by itself | Catalogue #32 | `core-auth` interceptor (401 latch) + the Delivery error mapper + the page |
| The token goes only to the Delivery API under `/api/agent` | D5, user story 6 | `core-auth` (configured by the app in T1/T3) |

Two backend facts make this work without any backend change (checked before coding):

- `GET /api/agent/me/application` uses the `DeliveryApplicantAccess` policy: signed in plus the `delivery.api` scope,
  **no role**. So an applicant can read their own application; every other agent endpoint needs the role.
- The Identity client `talabat-delivery-spa` already registers `http://localhost:4300/signin-callback` and
  `/signout-callback`.

## 2. Flow through the app

**An agent opens `/history?page=2` without a session.**

1. The router matches the Delivery shell route, which runs `authGuard` and then `deliveryAccessGuard`.
2. `authGuard` (core-auth) awaits `AuthStore.initialize()` (the same promise the app initializer started), finds no
   session and calls `AuthStore.signIn('/history?page=2')`. The return URL is passed through `safeReturnUrl`, so an
   absolute or `//evil` URL falls back to `/queue`. The guard returns `false`; the browser leaves for Identity.
3. Identity signs the agent in and redirects to `/signin-callback?code=…&state=…`. That route is **not guarded**. The
   `SigninCallbackPage` calls `AuthStore.completeSignInCallback(url)`, which exchanges the code (PKCE), stores the
   token in memory, and returns the saved return URL. The page clears the code from the address bar with
   `history.replaceState` and navigates to `/history` with `replaceUrl`.
4. This time `authGuard` passes, and `deliveryAccessGuard` reads `AuthStore.user().roles`. With `DeliveryAgent` it
   returns `true`; the shell and the History page render.

**A person without the role signs in.**

4b. `deliveryAccessGuard` returns `router.parseUrl('/application')` (a `UrlTree`, never an imperative navigate).
5. `/application` lives in the **access shell** and has only `authGuard`, never the access guard, so the two guards
   cannot bounce the person between each other.
6. `ApplicationPage` owns a `resource` whose loader calls the generated
   `ApplicantProfileApiService.getDeliveryApplicantApplication()`.
7. The request goes through the interceptors in this order: `correlationIdInterceptor` (adds the correlation id) →
   `authInterceptor` (adds `Authorization: Bearer …` because the URL is on the Delivery origin under `/api/agent`) →
   `deliveryErrorInterceptor` → `problemDetailsInterceptor` → backend.
8. Back again: on success the resource holds `{ applicationStatus }` and the template's `@switch` shows the state.
   On failure `problemDetailsInterceptor` builds core-http's untrusted transport error, `deliveryErrorInterceptor` maps
   it to a typed `DeliveryError`, and `authInterceptor` sees the status on its way out (401 → `handleUnauthorized()`,
   403 → `handleForbidden()`). The page branches on `DeliveryErrorCode` only.

The four view states on `/application`:

| State | When | What the person sees |
|---|---|---|
| Loading | resource loading | Spinner "Checking your application" (`role="status"`) |
| Error | `Unknown` or network | "We could not load your application" + Try again (`resource.reload()`) |
| Not found | `DeliveryAgentApplicationNotFound` (404) | "This account has no Delivery Agent Application" + Sign out only |
| Data | `PendingApproval` / `Rejected` / `Approved` | Under review + Sign out / Not approved + Sign out / Approved + Continue |
| Session ended | `SessionExpired` (401) | "Your session has ended" + Sign in again |
| Access unavailable | `AccessDenied` (403) | "Access unavailable" + Sign out |

## 3. File-by-file breakdown

### Routing and access (`projects/delivery/src/app`)

- **`app.routes.ts`** (modified): two kinds of route now. `accessRoute(path, title, loadComponent)` wraps one lazy
  page in the `AccessShellComponent`; it is used for `signin-callback`, `signout-callback` and `application` (the last
  one adds `canActivate: [authGuard]`). The Delivery shell route gains `canActivate: [authGuard, deliveryAccessGuard]`.
  The order matters: the role check needs a signed-in user, and the constitution's rule is "`authGuard` first".
- **`core/access/delivery-access.guard.ts`** (new): `deliveryAccessGuard`, a functional `CanActivateFn` that returns
  `true` or a `UrlTree` to `/application`. It lives in the app's `core` because it is cross-feature (it protects the
  queue, active and history features) and knows the Delivery domain (the role name), so it cannot be in `core-auth`.
- **`layout/access-shell.component.ts`** (new): the same handset column and brand bar as the Delivery shell, without
  the bottom navigation, because none of the agent's screens is open to an applicant or to a person mid sign-in.
- **`layout/delivery-shell.component.ts`** (modified): Sign out in the header (shared `tal-button`, ghost variant,
  pushed to the end with the logical `ms-auto`). It calls `AuthStore.signOut()`.

### Auth feature (`features/auth`)

- **`signin-callback.page.ts`** (new): completes the code exchange and navigates to the saved return URL. On failure
  it shows "Try sign-in again" and waits; it never redirects by itself.
- **`signout-callback.page.ts`** (new): completes the sign-out and then shows "You are signed out" with a Sign in
  button. Unlike the Customer app (which lands on the public restaurant list), the agent app has no public screen; a
  redirect to `/queue` would trigger `authGuard` and send the person straight back to Identity.
- **`application.page.ts`** (new): the page described above. Pages own their resources (design "Delivery app
  structure"); there is no store because nothing else needs the application status.

### Errors (`core/errors`)

- **`delivery-error.ts`** (new): `DeliveryErrorCode` (a `const` object plus its union type), `DeliveryError` and
  `isDeliveryError`. Same shape as the Customer's `app-error.ts`, separate by design (ADR-0002: one union per app).
  It holds the D22 wire codes, plus `SessionExpired` and `AccessDenied` (no backend code exists for 401/403) and
  `Unknown`. The reason-code and reason-note validation codes join with the failure report in T6.
- **`delivery-error.interceptor.ts`** (new): `deliveryErrorInterceptor`, the only place that looks at a raw status.
- **`app.config.ts`** (modified): the interceptor list becomes correlation id → auth → Delivery error → ProblemDetails,
  the same order as the Customer app.

### Tests

- **`agent-access.spec.ts`** (new, catalogue #23–#25, #31): real routes and guards, `AuthStore` and the generated
  client as doubles. Anonymous visit starts sign-in with the return URL; agent reaches the queue; a role-less person
  ends on `/application` from `/`, `/queue`, `/active`, `/history`; Sign out in the shell; both callbacks unguarded
  and loop-free.
- **`core/errors/delivery-error.interceptor.spec.ts`** (new, D22): every D22 code stays typed; unknown code → fixed
  copy, no raw fields; 401 → `SessionExpired`; 403 → `AccessDenied`; network flagged; a non-transport error passes.
- **`features/auth/application.page.spec.ts`** (new, catalogue #26–#30): the four view states through the real routes.
- **`features/auth/application-session.spec.ts`** (new, catalogue #32): the real `AuthStore` over a fake OIDC adapter,
  the generated client, the app's interceptor order and `HttpTestingController`.
- **`app.routes.spec.ts`** (comment only): the T3 tests run with an agent-role user, so the guards let them through.

## 4. Tricky concepts and decisions

- **Why the callbacks are unguarded.** A guard on `/signin-callback` would call `signIn()` before the code exchange
  finished, which redirects to Identity, which redirects back with a new code: a loop. `authGuard` even refuses the
  callback paths defensively, but the right fix is not to guard them at all.
- **Why `/application` has only `authGuard`.** If it also had the access guard, a role-less person would be sent from
  `/application` to `/application` forever. The access shell keeps it outside the guarded Delivery shell.
- **Why each access screen is its own wrapped route.** The first attempt put the three access pages as children of
  one `path: ''` route. Angular matches a component route with children when the remaining URL is empty, even if no
  child matches, so `/` rendered the empty access shell instead of reaching the Delivery shell. One wrapper per path
  avoids that.
- **"Approved" but no role.** The application can be approved after the token was issued. Roles come from the token,
  so the person needs a fresh token: Continue calls `signIn('/queue')`. Identity usually still has a cookie session,
  so this is a quick round trip, and the new token carries `DeliveryAgent`. If Identity still sends no role, the guard
  shows `/application` again; it is a user-driven step, not an automatic loop.
- **401 "once".** `AuthStore.handleUnauthorized()` has a latch: the first 401 clears local state and the Identity
  session store; later 401s do nothing until a new session is applied. The page then waits for "Sign in again". It
  never calls `signIn()` by itself, which is what would turn an expired session into a loop.
- **403 is not a session problem.** A 403 means "signed in, but not allowed" (for example the token lacks the
  `delivery.api` scope). Signing in again would give the same answer, so the page offers only Sign out.
- **Features never branch on status.** 401 and 403 carry no ProblemDetails `errorCode`, so the mapper derives typed
  codes from the status. That keeps the rule "branch on `AppErrorCode`" true for every view, and keeps the one
  status check in one file.
- **`resource` wraps plain-object errors.** Angular's `resource` stores a rejection that is not an `Error` as
  `ResourceWrappedError` with the original in `.cause`. `DeliveryError` is a plain object, so the page unwraps
  `.cause` before `isDeliveryError`. Without that, every typed error looked "unknown".
- **The guard is routing, not security.** A client can lie about its roles; it does not matter, because the Delivery
  API checks the role on every agent call. The guard only avoids showing screens that would fail.
- **Accessibility and the skin.** Every button is a shared `tal-button`, so it reads `--tal-touch-target` (56px) and
  `size="lg"` reads `--tal-touch-target-lg` (64px) for the one main action (Continue, Sign in again, Try sign-in
  again). Loading uses `role="status"`, errors `role="alert"`, the callback pages `aria-live="polite"`. Only logical
  utilities are used (`ms-auto`, `mt-6`).
- **Trade-off not taken: reading the role from the API.** The access guard could call `GET /api/agent/status` and treat
  a 403 as "not an agent". That costs a request on every navigation and mixes "not an agent" with "suspended" or a
  scope problem. The token role is what D18 specifies.

## 5. Commit trail

| Commit | Kind | What it proves |
|---|---|---|
| `test(delivery): add failing agent access routing tests` | red | 9 of 10 fail: no guard, no callbacks, no Sign out (the agent-reaches-queue case already held) |
| `feat(delivery): guard agent screens and add the sign-in callbacks` | green | Guards, access shell, callbacks, Sign out |
| `test(delivery): add failing Delivery error mapping tests` | red | 14 of 15 fail against a pass-through stub |
| `feat(delivery): map transport errors to typed Delivery codes` | green | The D22 union and the mapper, wired into the app |
| `test(delivery): add failing Delivery Agent Application state tests` | red | 7 of 7 fail against the placeholder page |
| `feat(delivery): show the Delivery Agent Application states` | green | The page and its states (and a test fix: the loading test must not await a request that never settles) |
| `test(delivery): prove 401/403 handling on /application through the HTTP chain` | test | Passed at once, because the two views were written in the previous green commit; mapping them to the generic error makes both tests fail |
| `docs(learning): add the P5-T4 walkthrough` | docs | This file |

## 6. Self-check questions

1. Why must `/signin-callback` have no guard, and what exactly would loop if it had `authGuard`?
2. A person's application was approved five minutes after they signed in. What do they see, and why does Continue
   start a sign-in instead of reloading the page?
3. Where is the only place in the Delivery app that looks at an HTTP status, and why there?
4. Why does a 403 offer Sign out but not Sign in again, while a 401 offers Sign in again?
5. If someone edits their token to add `DeliveryAgent`, what stops them from claiming a delivery?
