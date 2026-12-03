# T8 — Cart and checkout polish

Ticket: [#13](https://github.com/engakhattab/talabat-frontend/issues/13) · Spec: `specs/006-customer-order-tracking/design.md`
(D10, §4 tests 64–69) · Phase 3 / milestone M1, the last ticket before the Gate.

## 1. Domain and business intent

T8 makes *Checkout* feel finished (spec D10, "Phase 3 polish scope"). It adds no business rule. Every value the UI
shows still comes from the backend (Principle I):

| Polish item | Domain term | Who decides |
|---|---|---|
| The cart names its restaurant | *Cart* (`CartResponse.restaurantName`, added by B1) | Backend: a live name on the cart |
| "1 item" / "2 items" | *Cart* line quantities; order list `itemCount` (total quantity) | Backend gives the numbers; the UI only picks the word |
| One money format (`EGP 150.00`) | `MoneyDto` (`amount` + `currency`) | Backend gives amount and currency; the UI only formats them |
| Checkout opens at the top | — | UI only |
| The address dialog waits before showing "required" | *Customer Profile* address | Backend still validates the address on `POST /api/me/addresses` |
| "Order placed" success moment | *Order* just created by *Checkout* | Backend: the order and its *Customer Order Status* (`Placed`) |

**Decision taken during the ticket (owner, 2026-12-03):** the success moment is a banner on the order details page,
not a panel on the checkout page. The existing test `checkout.store.spec.ts` asserts `navigateByUrl('/orders/1042')`
after a successful checkout. A panel would have needed that test rewritten, and spec §4.1 does not list it as a test
we may rewrite. So checkout still navigates to the details page, which shows "Order placed" once.

## 2. Flow through the app

**Place order → success moment.** On `/checkout`, *Place Order* calls `CheckoutStore.submitOrder()`. The store calls
`CheckoutApiService.checkout` (generated client), which goes through the correlation-id, bearer and ProblemDetails
interceptors to `POST /api/me/checkout`. On success the store:

1. empties the cart locally (`applyEmptyCart`, as before);
2. records the new id: `PlacedOrderNoticeStore.record(orderId)`;
3. navigates to `/orders/:orderId`.

The router lazy-loads the orders feature (`authGuard` before `profileGuard`). `withComponentInputBinding` binds
`:orderId` to `OrderDetailsPage.orderIdParam`. The page's effect parses the id and calls
`placedOrderNotice.consume(id)`. That returns `true` once for the recorded id, which sets `justPlaced`. The template
then renders a `role="status"` banner, "Order placed", above the usual loading → data / error states. Polling
(T6) and cancel (T7) are unchanged.

**Any navigation → top of page.** `customerRouterFeatures` adds
`withInMemoryScrolling({ scrollPositionRestoration: 'top' })`. On every `NavigationEnd`, the router's scroller calls
`ViewportScroller.scrollToPosition([0, 0])` (on back/forward it restores the saved position instead). So
*Proceed to Checkout*, pressed at the bottom of a long cart, now lands at the top of `/checkout`.

**Read side.** The cart page reads `store.cart()?.restaurantName` and `store.totalItemCount()` (both already on
`CartStore`). The checkout summary reads `totalItemCount()`. The order list reads `order.itemCount`. All three pass the
number through `talCount: 'item'`, and every price goes through `talMoney`.

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `projects/shared-util/src/lib/count.pipe.ts` (new) | `talCount` pipe: `1 → "1 item"`, `n → "n items"`, optional irregular plural | Domain-free formatting used by three features (cart, checkout, orders). Features may not import each other, so it belongs in `shared-*`. It knows no domain word; the caller passes `'item'`. |
| `projects/shared-util/src/public-api.ts` | Exports the pipe | Barrels only at library roots |
| `projects/shared-util/src/lib/shared-util.spec.ts` | Unit test for `talCount` (1, 2, 0, irregular plural) | Library behaviour is tested in the library |
| `customer/.../core/router/customer-router-features.ts` (new) | Router features array: input binding + scroll-to-top | One source of truth that `app.config.ts` and the test both use, so the test exercises the real configuration, not a copy |
| `customer/.../core/router/customer-router-features.spec.ts` (new) | Test 67 | See §4: it bootstraps a root component so the router scroller starts |
| `customer/.../app.config.ts` | `provideRouter(routes, ...customerRouterFeatures)` | App-level wiring |
| `customer/.../core/placed-order/placed-order-notice.store.ts` (new) | One-shot "just placed" id: `record` / `consume` | Checkout (writer) and orders (reader) are separate features, so the hand-off lives in the app's `core/`, which both may import. It holds an id only, never order data. |
| `customer/.../order-placement.spec.ts` (new) | Test 69: real `CheckoutStore` + real router + real `OrderDetailsPage`, stubbed generated APIs | It spans two features, so it sits at the app level. A spec inside either feature would have to import the other. |
| `features/checkout/checkout.store.ts` | Calls `placedOrderNotice.record(orderId)` before navigating | The store owns the submit flow |
| `features/orders/pages/order-details.page.ts` | `justPlaced` signal, set from `consume(id)` when the id is bound; `role="status"` "Order placed" banner | The page owns its view state; consuming in the id effect ties the banner to the order shown |
| `features/cart/pages/cart.page.ts` | Line under the heading: restaurant name · item count | Page-level context, shown only in the loaded, non-empty state |
| `features/cart/components/cart-item-row.component.ts` | `DecimalPipe` + raw currency span → `talMoney` | That row was the one place with a second format (`150.00 EGP`) |
| `features/cart/components/cart-summary.component.ts` | Removed "All prices in EGP" and its `currency` helper | Every price now carries its own currency, so the note repeated it in a third style |
| `features/checkout/components/checkout-summary.component.ts` | Item count under "Order summary" | Same count as the cart |
| `features/orders/pages/orders.page.ts` | `{{ itemCount }} items` → `talCount` | Fixes "1 items" |
| `ui/address-form-modal.component.ts` | `showError(field)` = `touched() && invalid()` guards each error text, red border and `aria-invalid` | Signal Forms mark a field touched on blur, and `handleSubmit` already calls `markAsTouched()`, so errors appear on blur or Save, never on open |
| `cart.page.spec.ts`, `checkout-summary.component.spec.ts`, `orders.page.spec.ts` | Tests 64–66 under a `cart and checkout polish (T8)` block | Each screen proves its own format |
| `address-form-modal.component.spec.ts` | Test 68 | Component-level seam |
| `checkout.page.spec.ts`, `checkout-summary.component.spec.ts` (old fixtures) | `CartStore` mocks gain `totalItemCount` | Fixture completion only: no assertion changed |

## 4. Tricky concepts and decisions

- **The router scroller starts only at bootstrap.** `withInMemoryScrolling` provides a `RouterScroller`, but Angular
  calls `scroller.init()` from the router's `APP_BOOTSTRAP_LISTENER`, when the root component boots.
  `RouterTestingHarness` never bootstraps, so the first version of test 67 saw no scroll at all. The test now attaches a
  host element and calls `ApplicationRef.bootstrap(TestRoot)`, the same way `main.ts` starts the real app. Lesson: when
  a framework feature "does nothing" in a test, check *when* it gets initialised.
- **Global vs per-page scroll.** The ticket asks only for checkout. But `scrollPositionRestoration: 'top'` is the
  standard behaviour for every forward navigation, and it keeps back/forward restoration. A per-page
  `window.scrollTo` would be a DOM side effect in a component, and other pages would keep the bug.
- **One-shot hand-off instead of navigation state.** `router.navigateByUrl(url, { state })` would also carry "just
  placed". But it changes the call that the existing store test asserts exactly (see §1), and it disappears on reload
  in ways that are hard to test. A root-provided store with `consume()` that returns true only once is explicit and
  testable. A reload or a later visit shows no banner, which is what we want.
- **Accessibility.** The banner is `role="status"` (polite), so screen readers announce "Order placed" without moving
  focus. The address errors keep `role="alert"`, but now they fire only after the customer acts, not as a burst of
  three alerts when the dialog opens.
- **The money assertion.** The red commit used `/\d\s*EGP/` to catch the old `150.00 EGP` suffix. But it also matched
  across two adjacent prices (`EGP 150.00  EGP 300.00`), so it would always fail. The green commit uses
  `/EGP(?! \d)/`: every currency code must be followed by a no-break space and a digit, which is the `Intl`
  currency-prefix form. That check is stricter, not weaker: it also caught "All prices in EGP".
- **Zoneless.** All new state is signals (`justPlaced`, `touched()`), so no manual change detection is needed in
  production. The tests call `detectChanges()` as the other specs do.
- **RTL.** The new markup uses only `mt-*` / `px-*` / `gap-*` and `&middot;`, with no left/right properties, so it
  stays RTL-ready for the Gate's RTL smoke screenshot.

## 5. Commit trail

| Commit | Proves |
|---|---|
| `test(customer): add failing T8 cart and checkout polish tests 64-69` | Red: 9 assertions fail against the old UI. Stubs (`PlacedOrderNoticeStore` returning false, router features without scrolling) let each test fail on its assertion, not on a compile error. |
| `feat(customer): polish cart and checkout (T8)` | Green: customer 308/308, shared-util 3/3. Also fixes the money regex and completes two mocks (see §3, §4). |
| `docs(learning): add the T8 technical walkthrough` | This file (Quality Gate 6). |

## 6. Self-check questions

1. Why does `talCount` live in `shared-util`, while `PlacedOrderNoticeStore` lives in the customer app's `core/`?
2. Test 67 bootstraps a root component. Which Angular mechanism needs that, and what would happen with only
   `RouterTestingHarness`?
3. Why did we not show the success moment as a panel on the checkout page, which was the first recommendation?
4. A customer opens the address dialog, tabs out of Street without typing, then presses Save. Which errors are visible
   after each step, and which signal drives each one?
5. Why is `/EGP(?! \d)/` a stronger check than `/\d\s*EGP/`, and what did it catch that the old one could not?
