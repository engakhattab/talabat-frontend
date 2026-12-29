# Fix: the dead end after a sign-in that was not completed (technical walkthrough)

Scope: the Customer app and the Delivery Agent app. `core-auth` is unchanged, no page looks different, and there is no new
screen. The Owner app got the same fix in
[engakhattab/talabat-frontend#95](https://github.com/engakhattab/talabat-frontend/pull/95).

## 1. Domain and business intent

No business rule changes. This is about signing in, for a **Customer** and a **Delivery Agent**:

- **Sign-in happens only on `Talabat.Identity`** (Authorization Code + PKCE). When Identity cannot be reached, the app can
  only say so and offer another attempt.
- **Nothing retries by itself** (hotfix #61). One press makes one attempt.
- **A guest who came for a dish gets back to its kitchen** (specs/008, D7). That must survive a failed attempt.

The bug: a sign-in comes back broken, and `/signin-callback` says "Sign-in was not completed" with **Try sign-in again**.
The person presses it while Identity is down. The page changes to "Completing sign-in" and stays there for ever, with no
button. The same happened when Identity did open and the person came back with the browser's Back button.

What the fix promises: whatever happens to the second attempt, the person sees why and has a button.

## 2. Flow through the app

The page asked the store whether it had failed:

```ts
failed = () => this.auth.error()?.code === 'callback_failed';
```

But `AuthStore.error` holds the **last** problem of the whole session, and every attempt starts by clearing it:

```
callback fails       → error = callback_failed → failed() true  → the button
press → signIn()     → error = null            → failed() false → the spinner
Identity is down     → error = signin_failed   → failed() false → the spinner, for ever
or: Back (bfcache)   → error is still null     → failed() false → the spinner, for ever
```

Now the page keeps its own answer in a signal, set when `completeSignInCallback` rejects. It never goes back to `false`,
because this callback can never succeed any more. What happens next differs per app:

| | Customer | Delivery |
|---|---|---|
| A sign-in cannot start | stays on the page | goes to `/signin-unavailable` |
| What explains it | the line on top of the app: "Sign-in could not be started. Please try again." | that screen, and the same line |
| The way on | **Try sign-in again**, still with the kitchen of the dish | **Try again** |

In Delivery, two more buttons take the same way: **Sign in** after a sign-out, and **Continue** / **Sign in again** on
`/application`. They stayed usable before, but the page itself said nothing about the failure.

```
button → SignInStarter.start() → AuthStore.signIn('/queue') → works → the browser leaves for Identity
                                                            → fails → error = signin_failed, rejects
       → router → /signin-unavailable → signinUnavailableGuard: a failure is recorded → the screen
```

No Customer or Delivery API is called on these paths.

## 3. File-by-file breakdown

**Customer**

- `features/auth/signin-callback.page.ts`: `failed` is a signal of the page. `retry()` does the same as before; its
  comment says why it stays.
- `features/auth/signin-callback.page.spec.ts`: the double of `signIn` clears the error, as the real store does. A second
  `describe` renders the page inside the real `App` with the real `AuthStore`; only Identity (`OIDC_ADAPTER`) is a double.
  It needs `App`, because the explanation is in the line that `App` draws.

**Delivery**

- `core/auth/sign-in-starter.ts` (new): starts a sign-in from a button and leaves for `signInUnavailableUrl` when it
  cannot. Three pages need it, so it is a service. It is in the app's `core/auth` and not in `core-auth`, because the
  Customer wants a different answer. It is the same small service as in the Owner app, without the return URL that no
  Delivery page passes.
- `features/auth/signin-callback.page.ts`: the page's own `failed` signal, and the starter.
- `features/auth/signout-callback.page.ts` and `features/auth/application.page.ts`: the starter.
- `features/auth/signin-unavailable.page.ts` is unchanged: its retry is already on the screen that explains the problem.
- `features/auth/signin-unavailable.spec.ts`: the four buttons and the Back button, with real routes, guards and store.
- `agent-access.spec.ts`: the double of `signIn` clears the error, and the test for "no loop" also checks that the button
  is still there after the press.

## 4. Tricky concepts and decisions

- **A shared "last error" is not a page's state.** The store's error answers "what is wrong with the session now?". The
  page asked it "did *my* callback fail?". The two agree until somebody else writes the error. State that belongs to one
  page should live in that page.
- **A test double can hide the bug.** The old double of `signIn` did nothing, so the error stayed `callback_failed` and
  the page looked fine. The real one clears the error first. That is why most new tests use the real store and replace
  only Identity.
- **Why the Customer does not go to its `signInUnavailableUrl`.** That is `/restaurants`, the market. It is a good place
  for `authGuard`, which must leave the page it guards. But the shell around the market calls `forgetAbandonedDish()`: a
  guest who lands there has given up the trip, so the remembered dish is deleted. The callback page is outside the shell,
  so staying keeps the dish, the button and the explanation. A Customer screen like Delivery's would need an approved
  board first.
- **The back/forward cache (bfcache).** The browser can freeze a whole page, memory included, and show it again on Back.
  Nothing is constructed again, so `ngOnInit` does not run. `AuthStore` listens to `pageshow` to allow a new sign-in; the
  signal is what keeps the button on the page.
- **Back from `/signin-unavailable` also works.** It creates the callback page anew. `AuthStore` remembers the result of
  the callback, so it rejects again and the button is back, without a second request to Identity.
- **The session restore matters in the tests.** The app starts `AuthStore.initialize()` on every page load, and it clears
  the error when it begins. Without it in the test, `signinUnavailableGuard` started it after the failure, lost the error
  and made a second attempt. The tests start it as the app does.
- **Promises that Angular cannot see.** `whenStable()` does not wait for plain promises, so the first version of these
  tests failed for the wrong reason: the button was not there *yet*. The tests let a timer pass first, and each one was
  run against the old code to read its message.
- **Limit: the `catch` also covers the navigation.** If the sign-in works but the file of the next page cannot be loaded,
  the page now says that sign-in was not completed, where it used to wait for ever. The words are not exact, but there is
  a button.

## 5. Commit trail

1. `test(auth): reproduce the dead end ...`: red. Two Customer tests and six Delivery tests fail, with "Completing
   sign-in" on the page or with the wrong address.
2. `fix(auth): keep a way on ...`: green, without touching the tests.
3. `docs(learning): ...`: this walkthrough.

## 6. Self-check questions

1. Why did `failed()` turn false although the callback had really failed?
2. The old tests pressed the button too. Why did they pass?
3. What would the guest lose if the Customer page went to `/restaurants` after a failed retry?
4. Why does the button survive a return from the back/forward cache now, although no code of the page runs?
5. Why is `SignInStarter` in the Delivery app and not in `core-auth`?
