# Phase 6b gate: the whole phase, checked as one app

Ticket: [#73](https://github.com/engakhattab/talabat-frontend/issues/73) · Design:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) (test catalogue 56–58) · ADR:
[`docs/adr/0003-adopt-otlob.md`](../adr/0003-adopt-otlob.md).

## 1. Domain and business intent

Every ticket of the phase was checked on its own. The gate asks a different question: does a person get from "no account"
to "food at the door", across both apps, on the merged code? So it ran every suite, both live E2E suites, and one long
walk: a new *Customer* orders, an *Agent* takes the *Delivery*, the *Customer* watches, then one order is cancelled and one
fails. After that two reviews read the whole phase, not one ticket. This ticket fixes what they found.

| Rule | Who enforces it |
|---|---|
| Only an account with the `Customer` role may touch the *Cart* (`CustomerAccess`) | **The backend.** It reads the role from the access token |
| Creating a profile gives the role | **The backend.** The UI has to ask for a new token to profit from it |
| An order goes to the default address unless the customer chose another for this order (D8) | The UI chooses; the backend checks that the address is theirs |
| A paused kitchen is "Closed for now" and shows no time (D4) | **The backend** sends `ClosedForNow`; the UI only words it |
| The agent's note stays between the agent and the business | **The backend** never sends it to the customer; the UI may not promise otherwise |

## 2. Flow through the app

**The defect the walk found.** Somebody who applied as an agent has an account and no customer profile.

1. They tap a dish in the Customer app and sign in. The token says: no `Customer` role.
2. `profileGuard` gets 404 from `GET /api/me/profile` and returns the `UrlTree` of `/onboarding`.
3. They save the form: `POST /api/me/profile` → 200. The backend adds the role **to the account**.
4. `POST /api/me/cart/items` → **403**. The token in memory is from step 1 and still says "no role".

A token is a photograph of the account at sign-in. The fix is step 3b, in `OnboardingPage.goOn()`:

- `AuthStore.renew()` → `OidcAdapter.renew()` → `UserManager.signinSilent()`. Identity knows the browser and answers with a
  token that has the role, without the page being left.
- It worked: read the *Cart* again (the first read was the 403) and navigate to `returnUrl`.
- It didn't, for example because the browser blocks the cookie in a frame: `signIn(returnUrl)`. That is a full redirect,
  but the customer is still signed in there, so it comes straight back.

**An order without an answer.** `settleUnansweredOrder` crosses the note out once the tray is found empty. `OrdersPage` may
have read its list a moment before the order arrived. An `effect` now sees the note go away and reloads the `resource`.

## 3. File-by-file breakdown

| File | What and why |
|---|---|
| `core-auth`: `oidc-adapter.ts`, `oidc-client.adapter.ts`, `auth.store.ts` | `renew()`. It lives in `core-auth` because only that library may speak OIDC. It knows nothing about roles or profiles, so it stays domain-neutral. The adapter already had this as the private `restoreSilently()` |
| `customer/.../onboarding.page.ts` | Renews before it goes on, and falls back to the sign-in page |
| `customer/src/app/app.ts`, `app.html` | A refused request no longer puts "You do not have permission…" over the whole app: the page that asked already says what went wrong. Session errors stay on top |
| `core/delivery-address/delivery-address.store.ts` | Choosing the default address clears the choice instead of pinning its id, so a later change of the default counts |
| `core/cart/tray-menu.store.ts`, `features/tray/tray.store.ts`, `tray.component.ts` | An empty tray forgets its kitchen's menu; the next first dish reads it again. `closed` is now the hours themselves, so the heading and the button read one source |
| `core/kitchen/closed-heading.ts` (new), `closed-sentence.ts`, `cart.store.ts`, `kitchen-tray.store.ts` | One wording for a paused kitchen everywhere: "is closed for now" |
| `features/orders/pages/orders.page.ts` | Reloads when an unanswered order is settled |
| `features/not-found/`, `features/auth/*-callback.page.ts` | The last three pages in the old look |
| `delivery/.../active-delivery.page.ts` | "Give this order back?" is a sheet on a phone, like every other question (`DESIGN.md` §5.3) |
| `delivery/src/app/ui/failure-report-dialog.component.ts` | With "Another reason", it says that the customer doesn't see the note |
| `delivery/.../door.store.ts`, `last-delivery.store.ts` | Storage keys start with `talabat.`: users see "Otlob", code stays "Talabat" (`DESIGN.md` §10) |
| `talabat-web/DESIGN.md`, `CLAUDE.md`, `specs/008` | The "moving the code" section is gone, because the code has moved |
| `customer/src/app/testing/customer-app.ts` and the specs | The auth double can renew; one test per defect |

## 4. Tricky concepts and decisions

- **Why no earlier test saw the 403.** The app tests replace the backend, and the double let everybody order. The live suites
  use an account that always had the role. Only a new account that starts in the *other* app meets it. The new test makes the
  double refuse until `renew()` was called.
- **`computed` over `isAuthenticated` doesn't notice a renewal.** It is `true` before and after, so the cart's `effect`
  doesn't run again. That is why onboarding asks for `cart.reload()` itself.
- **An emptied tray still has a kitchen.** The backend keeps `RestaurantId` on a *Cart* whose last item was removed. The first
  version of the menu fix watched for `restaurantId === null` and never fired; the test double, which behaves like the
  backend here, caught it. The question is `isEmpty()`.
- **Pin or follow?** `chosenId = the default's id` and `chosenId = null` look the same on the screen. They differ only after
  the default changes. When two states look alike, store the one that says what the customer meant.
- **Tests that changed their words** (ROADMAP working rule 3): the paused kitchen (D4, `DESIGN.md` §5.2) and the not-found
  page (ADR-0003). None was removed or skipped.

## 5. Commit trail

1. `test(...)`: one failing test per defect.
2. `fix(core-auth)`, `fix(customer)`, `fix(delivery)`: each turns its own tests green.
3. `docs(design)`: `DESIGN.md` §11 deleted, and what pointed to it.
4. `docs(learning)`: this file.

## 6. Self-check questions

1. The backend gave the role at once. Why did the next request still get a 403?
2. Why does `renew()` return a boolean, instead of ending the session as a failed automatic renewal does?
3. Why does `OnboardingPage` reload the cart itself, although `CartStore` has an `effect` on the auth state?
4. A customer picks the address that is already the default. What should happen when they change the default later, and
   which value of `chosenId` gives that?
5. Which defects here could a unit test never have found first, and what in the walk made them visible?
