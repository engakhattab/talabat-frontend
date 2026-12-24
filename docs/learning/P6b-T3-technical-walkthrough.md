# P6b-T3 technical walkthrough: the market, a kitchen, and the guest's dish

Ticket: [frontend #68](https://github.com/engakhattab/talabat-frontend/issues/68), which includes the bug
[#59](https://github.com/engakhattab/talabat-frontend/issues/59) · Spec:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) (tests 21 to 27) · Boards:
[60](../design/otlob-2026-12/60-first-market-and-kitchen.webp),
[64](../design/otlob-2026-12/64-first-problems-and-states.webp),
[65](../design/otlob-2026-12/65-first-wide-screen.webp) · Decision: [ADR-0003](../adr/0003-adopt-otlob.md)

## 1. Domain and business intent

A *Customer* could build a whole *Cart* at a *Restaurant* that wasn't taking orders, and heard about it only at the last
tap (#59). A guest who tapped "Add to cart" was sent to sign in, and the dish was lost on the way. This ticket fixes both
and builds the two pages in the Otlob design.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D1 | No welcome screen. The guest's sentence and "Sign in" stand above the kitchens | UI |
| D3 | Open kitchens first, then "Closed now". One request asks for 50 | UI sorts; the backend says who is open |
| D4 | A closed kitchen can be read, but no dish can be added. A *Paused* one says "Closed for now", with no time | See below |
| D6 | The tray button on top replaces the floating cart button | UI |
| D7 | A guest's dish is on the tray once, after sign-in, in the same kitchen | UI remembers, the backend adds |
| D30 | Hours have AM or PM | UI formats, the backend sends |
| D31 | "Ran out", in words and without a button | `isAvailable` comes from the API |
| `DESIGN.md` §3.1 | "EGP 95", and "EGP 95.50" only with piastres | UI formats; the amount always comes from the API |

**Who has the last word?** The backend does, at *Checkout*: it refuses an order for a closed restaurant. But it still
**accepts dishes** into the cart of one. So the page has to stop adding by itself, also for a remembered dish. That is
help for the customer, not a rule the UI owns.

## 2. Flow through the app

### Reading a kitchen

```text
/restaurants/7 → CustomerShellComponent → RestaurantMenuPage
  restaurantId (route input) → parsedId → resource() → CatalogApiService.getRestaurantMenu
  → interceptors → backend → MenuResponse { openState, opensAt, closesAt, products }
  → menu (linkedSignal) → closed, words, photo (computed) → template
```

The open state is in the menu response itself. So a direct link, a reload and a kitchen that isn't among the first 50 all
work the same way. The list is never asked. The four view states are: grey shapes while loading, "We couldn’t load this
kitchen" with "Try again", "We can’t find this kitchen", and the data ("No dishes yet" when the menu is empty).

### A guest taps "+"

```text
"+" → KitchenTrayStore.add → CartEntryCoordinator.handle
  guest? RememberedDishStore.remember({ restaurantId, productId, quantity }) → AuthStore.signIn('/restaurants/7')
  ── the browser leaves; all memory is gone ──
/signin-callback → /restaurants/7 → the menu loads → effect → KitchenTrayStore.receiveRememberedDish
  no profile yet?     → /onboarding?returnUrl=/restaurants/7, and the dish stays remembered
  take()              → the dish is removed from storage NOW, before anything is sent
  closed, or ran out? → say so, send nothing
  otherwise           → CartStore.addItem → 200 → "We kept your dish, Mona"
                                          → another kitchen's cart → the usual question first
                                          → refused → say why, and read the menu again
```

### Changing a quantity

"+" on a dish that is already on the tray calls `updateQuantity(n + 1)`, and the minus calls `n - 1`. The number on the
screen is always the one in the cart the server sent back. Nothing is added up in the browser, the total neither.

## 3. File-by-file breakdown

All paths are under `talabat-web/`, and `app/` means `projects/customer/src/app/`.

### Libraries

| File | Change | Why there |
|---|---|---|
| `shared-util/…/money.pipe.ts` | No empty piastres | Every page already used this pipe, so one line changes them all |
| `shared-util/…/clock-time.ts` (new) | "23:00:00" becomes "11:00 PM" | Knows nothing about restaurants |
| `core-auth/…/auth.store.ts` | Sign-in can start again after the Back button | Section 4 |

### `app/core`: shared by features that may not import each other

| File | What it does |
|---|---|
| `cart/cart.store.ts` (moved from `features/cart`) | The catalog needs the tray too, and a feature never imports another feature. It also learned to say how the question about two kitchens ended, and to ignore a load that is older than a change |
| `cart-entry/cart-entry-coordinator.service.ts` | One way onto the tray: guest, question, refusal |
| `cart-entry/cross-restaurant-dialog.component.ts` (moved) | The question. Its words are T4's |
| `cart-entry/cart-entry-request.ts` | The type "a dish of a kitchen", moved out of a component |
| `cart-entry/remembered-dish.store.ts` (new) | Three numbers in `sessionStorage` |
| `cart-entry/forget-abandoned-dish.ts` (new) | Forgets them when the trip is over |
| `profile/first-name.ts` (new) | The backend's rule from `User.GetFirstName`: up to the first space |

### `app/features/catalog`: the two pages

| File | What it does |
|---|---|
| `routes.ts` | `data: { scene }` tells the shell that a page starts with its own picture |
| `pages/restaurant-list.page.ts` | The market: the greeting, open, closed, and the four states |
| `pages/restaurant-menu.page.ts` | The kitchen. It loads and shows; it doesn't decide what a tap means |
| `kitchen-tray.store.ts` (new) | Decides that. The page provides it, so its messages go away with the page |
| `copy/open-state-copy.ts` (new) | The only place that turns the open state into words, for the list and the menu |
| `resource-error.ts` (new) | Both pages turn a failed request into the same sentence |
| `components/night-sky.component.ts` (new) | The sky, as one inline SVG |
| `components/restaurant-card.component.ts` | A photo card when open, a small grey row when closed |
| `components/menu-product-card.component.ts` | One dish, with the counter on its photo |
| `components/menu-header.component.ts` | Deleted: the name now stands on the photo |

### `app/layout`, `app/ui`, checkout, styles

| File | What it does |
|---|---|
| `layout/header.component.ts` | Address and tray for a customer, logo and "Sign in" for a guest. It lies on the picture on a phone |
| `layout/tray-button.component.ts` (new) | The tray with its number, and the same in words: "Your tray, 3 dishes" |
| `layout/page-scene.ts` (new) | Reads `scene` from the deepest active route |
| `layout/customer-shell.component.ts` | Pages from edge to edge; no tabs on a phone's kitchen page, which has its own bar |
| `layout/cart-entry-bar.*` | Deleted, with its styles in `styles.css` |
| `ui/quantity-stepper.component.ts` (new) | The counter. It is in `ui` because T4 needs it on the tray |
| `features/auth/signin-callback.page.ts` | "Try sign-in again" returns to the kitchen of the remembered dish |
| `features/checkout/checkout.store.ts` | Clear titles for `RestaurantClosed` and `RestaurantInactive` |

### Tests

| File | What it proves |
|---|---|
| `app/market-and-kitchen.spec.ts` (new) | Tests 21 to 27 and #59, through real routes, shell, pages and stores. Only the generated services, the breakpoint and the auth store are doubles |
| `e2e/customer-order.spec.ts` | The old journeys with the new words, and one new journey: the guest's dish against the real backend |
| Older specs | Changed only where an accepted decision changed what they check. The red commit names each decision |

## 4. Tricky concepts and decisions

**Remove first, then send.** The dish leaves the storage before the request starts. If the page reloads in between, the
dish may be lost, and the customer taps again. The other order could add it twice, and somebody pays for two. When you
can't have "exactly once", choose the failure that hurts less.

**A remembered dish needs an end.** `sessionStorage` lives as long as the tab. A guest who gives up and signs in an hour
later from "Orders" must not find a forgotten dish on the tray. `forgetAbandonedDish()` runs in the shell, on every page.
After each navigation it asks: still a guest? Landed somewhere other than that kitchen or onboarding? Then forget. A page
could not do this, because the pages that matter are the ones that know nothing about the dish.

**A race that only fast sign-ins show.** After sign-in `CartStore` loads the cart, and at the same moment the dish is
added. If the older answer, an empty cart, arrives last, the dish disappears from the screen. Every change now raises
`loadGeneration`, and a load whose number is no longer current drops its answer.

**Taps wait for each other.** "+1" is sent as an absolute number, so two quick taps could both send "2". `inTurn()` makes
one promise wait for the one before, and the quantity is read only when it is a tap's turn.

**The same "+" all the time.** If "+" and "− 1 +" were two different `@if` branches, Angular would destroy the button
under the keyboard's focus. The "+" stands outside the `@if`, so it stays the same element. When the counter goes away,
an `effect` moves the focus from the bin to the "+", but only if the bin had it.

**A menu that is a minute old beats an error page.** After a refusal the menu is read again. `resource.value()` throws in
the error state, so `menu` is a `linkedSignal` that keeps the last answer of the *same* kitchen.

**A clock time isn't a `Date`.** "10:00:00" is what hangs on the kitchen's wall in Cairo. `new Date()` would move it into
the reader's zone. The formatter only reads the text. A kitchen open all day sends `23:59:59.9999999`, which reads
"11:59 PM".

**Unknown isn't closed.** `isClosed()` is true only for the two closed states. If the state is missing, the menu works as
before, and the backend decides at checkout.

**Sticky, not fixed.** The bar at the end of a kitchen is in the normal flow, so it takes its own room, and at the end of
the page nothing is under it. `scroll-padding-block-end` does the same for a control reached with the keyboard.

**`role="status"` must be there first.** A screen reader announces a change inside a region it already knows. So the
region is always on the page, and only its content comes and goes. A normal tap is announced there too, hidden from sight,
because the counter already shows it.

**The Back button can bring back the memory.** Browsers may keep a page in the back/forward cache and restore it with all
its signals. `AuthStore` then still believed that sign-in was under way, and "Sign in" and "+" did nothing. The `pageshow`
event with `persisted: true` says that this happened. The first version of this fix was wrong although its test passed:
`oidc-client-ts` finishes its own promise on that same event, so a listener added after `await startSignIn()` came too late.
The test's double finished at once, which the real library never does. **A double that is kinder than the real thing proves
nothing**, so it now waits for `pageshow` as well.

**Back must not be a trap.** A new customer whose dish waits is sent to the profile form. If Back brings them to the
kitchen, sending them to the form again would lock them in. The router knows the difference: `trigger` is `popstate` after
Back, and `imperative` when the form itself sends them on.

**A disabled button can't take the focus.** In a closed kitchen "+" is disabled, so after the last dish is gone the focus
moves to the group around it, which is named after the dish.

**Trade-offs not taken.** No optimistic quantity: the number changes when the server agrees. No toast: the strip stays
until the next tap, so nobody has to read against a clock.

## 5. Commit trail

| Commit | What it proves |
|---|---|
| `refactor(customer): move the cart store …` | A pure move: files and imports, no behaviour |
| `test: cover the market … (red)` | 68 Customer tests fail, and `shared-util` doesn't compile without the formatter |
| `feat: write prices as "EGP 95" …` | One pipe changes every page |
| `feat(customer): remember the dish …` | Storage, and the rule that forgets |
| `feat(customer): build the market …`, `… the kitchen page …`, `… the address and the tray on top …` | The boards, piece by piece |
| `fix(customer): tell checkout in words …` | The last criterion of #59 |
| `test(e2e): …` | The same proofs with the new words, and the guest's dish live |
| `fix(customer): announce …`, `fix(core-auth): …` | Found in the running app and in the code review. Each behaviour fix has a test that failed first |
| `fix(customer): turn the night sky …` | Seen in an RTL screenshot: the moon stood behind white letters |
| `docs(learning): …` | This walkthrough |

## 6. Self-check questions

1. The backend refuses an order for a closed restaurant. Why must the page stop adding dishes too, and why isn't that a
   business rule in the UI?
2. What could a customer see if the remembered dish were removed *after* the request succeeded?
3. Why does the shell forget the dish, and not the kitchen page?
4. What breaks for a keyboard user if "+" and the counter are two `@if` branches?
5. Two answers arrive in the wrong order after sign-in: the added dish first, then the older, empty cart. What decides
   which one the page shows?
