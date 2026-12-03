# T4 technical walkthrough: keep the customer signed in on public pages after a refresh

Ticket: [#9](https://github.com/engakhattab/talabat-frontend/issues/9) · Design: `specs/006-customer-order-tracking/design.md`
**D12**, §4 T4 (tests 24–27), risk **R1**, gate check **75**.

## 1. Domain and business intent

A **Customer** who is signed in at Identity and refreshes or deep-links a public page (`/restaurants`,
`/restaurants/:id`) must still be shown as signed in, without a visible redirect to Identity. A visitor with no Identity
session stays a **guest** and sees no error.

Rules in play:

- **Constitution VI**: tokens in memory only. A refresh wipes memory, so the only way back is to ask Identity again.
- **D12**: restore silently (hidden iframe, `prompt=none`). The design made T4 start with a **spike**, because
  `http://localhost:4200` and `https://localhost:7237` are *cross-site* (different scheme), so the browser might not
  send the Identity cookie in an iframe (R1).
- **Backend authority**: Identity decides whether a session exists; the SPA only asks. Nothing in the backend changed.

### Spike result (recorded for the PR)

The throwaway branch `prototype/silent-restore` (local only) called `signinSilent()` when memory held no user.

| Browser | Result |
|---|---|
| In-app Chromium pane, signed in | PASS, 754 ms, header signed in, no top-level navigation |
| Chrome, normal profile, signed in | PASS, 845 ms |
| Chrome, signed out | `login_required` in 172 ms, guest, no error |
| Chrome Incognito (third-party cookies blocked) | `login_required` in 168 ms, guest, no error; "Add to cart" then signs in through the guard's top-level redirect with no password |

The prediction before the spike (the cookie is `SameSite=Lax`, so it fails) was **wrong**: the Identity cookie
reached the cross-site iframe, so it is sent as `SameSite=None; Secure`. The owner accepted the spike as **PASS**, with
third-party-cookie-blocking browsers as a **known limit**: there the behaviour falls back to D12 (c), today's
behaviour, without an error.

## 2. Flow through the app

```
main.ts ──(inside the silent iframe?)── yes ─► completeSilentSignInInFrame(): post the URL to the parent, stop
   │ no
   ▼
bootstrapApplication → app initializer (provideAuthSessionRestore)
   await AUTH_CONFIG_READY → void AuthStore.initialize()      ◄── not awaited: the app renders now, as a guest
                                   │
                                   ▼  (memoised promise; authGuard awaits the same one)
                     OidcClientAdapter.initialize()
                       in-memory user? ── yes ─► session
                       no ─► restoreSilently(): UserManager.signinSilent()
                               hidden iframe → 7237/connect/authorize?prompt=none
                               → 4200/signin-callback?code=… (iframe) → postMessage to parent
                               → POST 7237/connect/token → session
                             login_required / timeout ─► null (guest, no error)
                                   │
                                   ▼
                AuthStore signals: user, accessToken, initialized
                                   │
                                   ▼
       HeaderComponent.signedIn = initialized() && isAuthenticated() → "Sign out" + name, Profile/Orders links
       ProfileStore / cart load /api/me/* once authenticated (authInterceptor attaches the bearer token)
```

Protected routes are unchanged: `authGuard` → `await auth.initialize()` (the same promise the initializer started) →
authenticated? continue : `signIn()` (top-level redirect). So a protected deep link never redirects before the silent
attempt has answered.

## 3. File-by-file breakdown

- `projects/core-auth/src/lib/provide-auth-session-restore.ts` (new): the app initializer that **starts** the restore.
  It lives in `core-auth` because it is domain-neutral auth plumbing. It is its own provider function so the shell test
  can install exactly the startup behaviour without building a real `UserManager`.
- `projects/core-auth/src/lib/provide-auth.ts`: its own blocking initializer is replaced by `provideAuthSessionRestore()`.
- `projects/core-auth/src/lib/oidc-client.adapter.ts`: `initialize()` falls back to `restoreSilently()`. Any failure
  maps to `null`, because both outcomes ("no session" and "cookie blocked") mean *guest*, not *error*. This is the only
  file that touches `oidc-client-ts`; the store and the tests see the `OidcAdapter` port.
- `projects/core-auth/src/lib/oidc-config.ts`: `silent_redirect_uri = <origin>/signin-callback`. That URI is already
  registered for `talabat-customer-spa`, so Identity needs no change.
- `projects/core-auth/src/lib/silent-sign-in-frame.ts` (new) + `public-api.ts`: detects "I am the silent iframe on
  `/signin-callback`" and only posts the result to the parent.
- `projects/customer/src/main.ts`: does not bootstrap inside that iframe. Otherwise the iframe would boot a second app,
  whose initializer would start its own silent sign-in.
- `projects/core-auth/src/lib/auth.store.spec.ts`: test **26**; `provideRouter([])` is added to the shared setup so the
  real `authGuard` can run.
- `projects/customer/src/app/layout/customer-shell.session-restore.spec.ts` (new): tests **24, 25, 27** at the shell
  seam. They use the real `AuthStore`, `HeaderComponent` and router, a fake `OIDC_ADAPTER` (the port), and a wide
  `BreakpointObserver` so the session area is in the header row.

## 4. Tricky concepts and decisions

- **Non-blocking restore.** Awaiting the silent sign-in in the initializer would hold every first paint for about
  0.8 s, and for up to the silent timeout when Identity is down. Starting it instead shows "Browsing as guest" for a
  moment, then switches. Correctness for protected routes comes from **memoisation**: `initialize()` stores one promise
  (`this.initialization ??=`), so the guard waits for the restore instead of racing it (test 26).
- **Zoneless rendering.** Nothing calls `detectChanges`: the restore ends by setting signals (`userState`,
  `accessTokenState`, `initializedState`), and signals schedule the render.
- **Schemeful same-site and third-party cookies.** http↔https on `localhost` is cross-site. The iframe works only
  because Identity's cookie is `SameSite=None; Secure` and Chrome still allows third-party cookies by default.
  Incognito, Safari and Firefox's strict mode block it; the result is a fast `login_required`, so the customer is a guest
  until a protected page, whose top-level redirect sends the first-party cookie.
- **Why not a refresh token in storage?** That is D12 (b): it needs a constitution amendment (tokens in memory only).
- **Test 26 was green before the code.** The store already memoised `initialize()`. It is kept as the guard rail that
  makes the non-blocking design safe; tests 24, 25 and 27 were the real red.

## 5. Commit trail

1. `test(customer): add failing D12 session restore tests 24-27`: red. 24, 25 and 27 fail on assertions, because
   nothing restores at app start; an empty `provideAuthSessionRestore()` stub avoids a compile-only red. 26 already
   passes (explained above).
2. `feat(core-auth): restore the Identity session at app start on every route`: green. All unit targets pass
   (customer 249, core-auth 67, core-config 21, core-http 17, shared-ui 5, shared-util 2) and the production build
   passes with the bundle audit. Checked live: a deep link to `/restaurants/1` shows the customer signed in.
3. `docs(learning): add the T4 technical walkthrough`: this file.

## 6. Self-check questions

1. Why does a refresh lose the session at all, and which constitution rule forces that?
2. What would go wrong if `main.ts` bootstrapped the app inside the silent iframe?
3. The initializer does not await the restore. What stops `authGuard` from redirecting to Identity before the silent
   attempt answers?
4. Why does `restoreSilently()` turn every failure into `null` instead of an `AuthError`?
5. In Incognito the header shows a guest after a refresh, but "Add to cart" signs in without a password. Why does the
   top-level redirect get the cookie when the iframe did not?
