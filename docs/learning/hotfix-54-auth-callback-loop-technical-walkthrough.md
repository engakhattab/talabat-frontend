# Hotfix #54 — the sign-in callback loop (technical walkthrough)

Issue: [engakhattab/talabat-frontend#54](https://github.com/engakhattab/talabat-frontend/issues/54).
Scope: `core-auth` only, so the fix reaches both the Customer and the Delivery Agent apps.

## 1. Domain and business intent

There is no business rule here; this is the **sign-in** plumbing every protected screen depends on. The rules in play:

- **Authorization Code + PKCE through `Talabat.Identity`**, tokens kept **in memory only** (constitution, Auth). A page
  reload therefore always starts with no user, and the app tries a hidden `prompt=none` **silent sign-in** to restore
  the Identity session (design decision **D12**, `provide-auth-session-restore.ts`).
- **`authGuard`** waits for that restore, then either lets the route through or starts a redirect sign-in.
- Identity (the backend) is authoritative for who is signed in. The SPA never invents a session; it only must not
  **throw away** a valid one it was just handed.

The bug: after signing out and back in, the app sometimes bounced between Identity and `/signin-callback` forever,
each time with a new `code` in the URL. The fix keeps two promises:

1. A late or empty restore result never clears a session that the redirect callback already applied.
2. No silent sign-in starts while the app sits on the sign-in callback path.

## 2. Flow through the app

Before the fix, on the callback page load (`/signin-callback?code=…&state=…`):

```
app initializer ──► AuthStore.initialize() ──► adapter.initialize()
                                                  getUser() → null (memory is empty after a reload)
                                                  signinSilent() → hidden iframe to Identity …  (pending)
SigninCallbackPage.ngOnInit ──► AuthStore.completeSignInCallback(url)
                                   adapter.completeSignInCallback → session
                                   applySession(session)          ✅ signed in
                                 router.navigateByUrl(returnUrl)
                                   authGuard → await AuthStore.initialize()   (same memoised promise, still pending)
… iframe answers "login_required" (Chrome withholds the Identity cookie in the cross-site iframe)
adapter.initialize() → null ──► runInitialization: clearLocalState()   ❌ session wiped
authGuard: isAuthenticated() === false ──► signIn() ──► Identity still has its cookie session
                                                       ──► redirects straight back with a new code ──► repeat
```

After the fix:

- `OidcClientAdapter.initialize()` sees `window.location.pathname === '/signin-callback'` and answers `null` without
  the iframe. The page is about to complete sign-in itself; a second, parallel sign-in has nothing to add.
- `AuthStore` records `callbackSessionApplied = true` once `completeSignInCallback` applied a valid session. From then
  on, `runInitialization` ignores whatever the restore returns (`null`, a session, or an error) and only marks itself
  initialized. The guard therefore sees `isAuthenticated() === true` and lets the route through.

Either change alone breaks this particular loop; both are kept because they protect against different timings. The
adapter check removes the race at its source on the callback page. The store flag covers any ordering where a restore
result arrives after the callback anyway (for example a restore started on another path).

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `projects/core-auth/src/lib/auth.store.ts` | New private `callbackSessionApplied` flag, set after a successful callback; `runInitialization` returns early (both the success and the `catch` path) when it is set. | The store owns session state and decides what an initialization result means. The adapter cannot know that the callback already ran. |
| `projects/core-auth/src/lib/oidc-client.adapter.ts` | `initialize()` returns `null` before `restoreSilently()` when the window is on `SIGNIN_CALLBACK_PATH`. | The adapter owns the `oidc-client-ts` details (`signinSilent`, the iframe). Whether to open the iframe is a protocol decision, so it sits next to the protocol call. It reuses the `SIGNIN_CALLBACK_PATH` constant from `oidc-config.ts`, which already defines `redirect_uri`, so the check cannot drift from the configured callback. |
| `projects/core-auth/src/lib/provide-auth-session-restore.ts` | Doc comment only: explains both guarantees. | That is where a reader first meets "restore on every load". |
| `projects/core-auth/src/lib/auth.store.spec.ts` | New test: callback first, then initialization resolves `null`, then the real `authGuard` runs. | Seam 1: `AuthStore`'s public API plus the real guard, with the adapter as a double. |
| `projects/core-auth/src/lib/oidc-client.adapter.spec.ts` | New spec: a real `UserManager` (in-memory stores, no network) with `signinSilent` spied; one test on `/signin-callback`, one on another path. | Seam 2: the adapter's public `initialize()`; only the network edge (`signinSilent`) is stubbed. |

Everything stays app-neutral: `core-auth` knows the callback path it already configures, but no app route.

## 4. Tricky concepts and decisions

- **Memoised initialization.** `initialize()` caches its promise so the app initializer and every guard share one
  restore. That is what made the bug possible: the guard on the return URL awaited a promise started *before* the
  callback ran, and its late result overwrote newer state. The flag is the usual cure for "a stale async result
  lands after a newer one": let the newer writer win.
- **Why ignore even a non-null restore result?** After the callback, the store already holds the freshest tokens from
  the code exchange. A restore result is at best equal, so applying it adds nothing and only creates another ordering
  to reason about.
- **Why ignore a restore failure too?** `initialization_failed` sends the guard to the public fallback. If the
  callback already signed the user in, that error is irrelevant; showing it would wrongly bounce a signed-in user.
  When no callback ran, the failure path is exactly as before.
- **Unchanged paths.** Session expiry (`onSessionExpired`), refresh failure and 401 (`handleUnauthorized`) still clear
  the session at any time: the flag only gates the one-time initialization result.
- **Why not stop the app initializer on the callback path instead?** `authGuard` calls `initialize()` itself, after
  the callback navigated away, and would then run a silent sign-in from the return URL. The store flag makes that
  harmless, but putting the "no iframe on the callback" decision in the adapter keeps it in one place.
- **Third-party cookies.** The iframe origin (`https://localhost:7237`) differs from the app (`http://localhost:4300`),
  so browsers may withhold Identity's cookie. The silent restore is best effort by design (D12): an empty answer means
  "stay a guest", never "sign out a user who just signed in".
- **Limits of the tests.** They prove ordering and the decision not to open the iframe; they cannot reproduce Chrome's
  cookie policy. That is a manual check in a real browser.

## 5. Commit trail

1. `test(core-auth): reproduce the sign-in callback loop (#54)` — both new tests, committed alone and seen failing:
   the store lost its session (`isAuthenticated()` was `false`), and `signinSilent` was called once on
   `/signin-callback`.
2. `fix(core-auth): stop the sign-in callback loop (#54)` — the store flag and the adapter check; all 97 `core-auth`
   tests pass.
3. `docs(learning): …` — this walkthrough.

## 6. Self-check questions

1. Why does a page reload on `/signin-callback` always start with no user in memory, and what does the app do about it?
2. In the old code, which line turned a harmless "no session" answer into a sign-out, and why was the guard waiting on it?
3. Why is the fix split between `AuthStore` and `OidcClientAdapter` instead of living in one of them?
4. If the silent restore *fails* (throws) after a callback succeeded, what does the guard now do, and why?
5. Which session-ending paths still clear the session after the fix, and why does the new flag not block them?
