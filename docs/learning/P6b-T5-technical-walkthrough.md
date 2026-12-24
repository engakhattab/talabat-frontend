# P6b-T5 technical walkthrough: following an order, and ordering it again

Ticket: [frontend #70](https://github.com/engakhattab/talabat-frontend/issues/70) · Spec:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) (tests 36 to 44) · Boards:
[62](../design/otlob-2026-12/62-first-following-an-order.webp),
[63](../design/otlob-2026-12/63-first-after-dinner.webp),
[64](../design/otlob-2026-12/64-first-problems-and-states.webp),
[65](../design/otlob-2026-12/65-first-wide-screen.webp) · Decision: [ADR-0003](../adr/0003-adopt-otlob.md)

## 1. Domain and business intent

After *Checkout* the *Customer* has one question: where is my food? The page of an order now answers it with one
picture, one sentence and the times that really happened. When the food is there the page is green for two hours, and
later it is a receipt. From there, or from the list, the same dishes go on the tray again with one tap.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D12 | Cancelling exists only while the *Customer Order Status* is `Placed` | Backend (`409`); the UI hides the button |
| D13 | "Ready" says who collects the food, or that it waits for an agent | UI, from `deliveryAgentAssigned` and the first name |
| D14 | The strip shows the newest active order and "+1 more" | UI |
| D15 | "Delivered" is green for two hours after `deliveredAt`, then a receipt | **UI only** |
| D16 | "Order again" reads today's menu, fills the tray and never sends | UI decides what to add; the backend checks every dish and sets every price |
| D17 | Each ending says why. "You haven't paid anything" only after a refusal or a cancellation | UI |
| D18, D32 | No "Order again" after a refusal or somebody else's cancellation, nor on a cancelled row in the list | UI |
| D33 | An ended ring shows how far the order got only where the times say so | UI |
| D34 | After a lost connection the last data stays, greyed, with its time | UI |

The UI computes no arrival time, no price and no total. A stage without a time shows none.

## 2. Flow through the app

### Following one order

```text
/orders/35 → authGuard → profileGuard → OrderDetailsPage
  load() → OrdersApiService.getOrderDetails → interceptors → backend
  order (signal) → orderStage()    → ring + stage line
                 → orderHeadline() → sentence
                 → injectFreshDelivery() → green, or OrderReceiptComponent
  settled({ ok, keepPolling }) → the scheduler asks again in 10 s, or never again
```

A failed poll leaves `order` as it is and sets `refreshFailed`. The template then removes the colour and says "Not up to
date since 8:29". The four view states are loading (grey shapes), failed, not found, and the order itself.

### Ordering again

```text
tap → OrderAgainStore.start(order)
  1 the lines            (the list has none, so it reads the order first)
  2 today's menu         → closed, or nothing left? say so and stop
  3 the tray             → another kitchen's? ask once
  4 today's menu again   only after that question
  5 CartStore.fillUp()   → getCart, then add only what is missing
  6 /cart                → the tray says by name what isn't on today
```

### The strip

```text
CustomerShellComponent → @defer → OrderStripComponent → getOrders(page 1) → ActiveOrdersStore
OrdersPage ─ heardAll() ─────────────────────────────────────────────────────↗
OrderDetailsPage ─ heard() ──────────────────────────────────────────────────↗   → the dot on the Orders tab
```

`ActiveOrdersStore` never asks. Whoever is on the screen asks and tells it.

## 3. File-by-file breakdown

Paths are under `talabat-web/projects/customer/src/app/` unless they say otherwise.

### `core/`: what the shell, the pages and the tray share

The shell is in the main bundle, and its audit fails on `features/**`. Features never import other features. So
everything that two of them need lives here.

| File | What and why |
|---|---|
| `orders/order-stage.ts` | Status and times → filled segments, ring state, `isOver`. The strip, the list and the page all ask it, so they can't disagree |
| `orders/order-headline.ts`, `orders/order-in-short.ts` | The long sentence of the page, and the short one of the list and the strip |
| `orders/agent-name.ts` | The first name or `null`: an agent can be assigned without a name |
| `orders/fresh-delivery.ts` | The only place that knows the two hours |
| `orders/active-orders.store.ts` | The active orders as last heard, for one customer |
| `order-again/order-again.store.ts` | The run above, from the page and from the list |
| `order-again/can-order-again.ts` | D18 as one pure function |
| `cart/cart.store.ts` | New `fillUp()`: many dishes as **one** change in the queue. A missing dish is recognised by `ProductNotFound` or `ProductUnavailable`, never by a bare 404 |
| `errors/app-error.ts` | New code `ProductNotFound`, which the backend already sent |
| `cart-entry/new-tray-question.service.ts` | The two-kitchens question, taken out of the coordinator so both use it |
| `kitchen/closed-sentence.ts` | Why a kitchen takes no orders |
| `polling/poll-scheduler.ts` | Moved from the feature because the strip polls too. The logic is unchanged |

### `features/orders/`

| File | What and why |
|---|---|
| `pages/order-details.page.ts` | Rewritten view; loads, polls, cancels, chooses the scene or the receipt |
| `pages/orders.page.ts` | Active orders as coloured cards, then "Earlier". Loading and paging work as before |
| `components/order-scene`, `order-look`, `order-top-row`, `scooter-drawing` | The picture: colour, tiles, ring, sentence |
| `components/order-lines`, `order-dishes` | The dishes and the total, also used by the receipt |
| `components/order-receipt`, `order-again` | The receipt, and the button with its reason |
| `components/active-order-card`, `earlier-order-row` | The two kinds of rows in the list. They get a DTO through `input()` |
| `components/cancel-order-dialog` | The sheet of board 62 |
| `copy/*` | Words only: the detail line, the reasons, the outcome in a row, the stage line, day and hour |
| Deleted: `order-timeline`, `order-progress-dots`, `order-status-copy` | Direction A |

### Shell, tray, shared

| File | What and why |
|---|---|
| `layout/order-strip.component.ts` | The strip, loaded with `@defer` |
| `layout/customer-shell`, `page-scene`, `tab-bar` | Room for the strip, a scene for the order page, the dot |
| `features/tray/components/tray.component.ts` | Says what "Order again" left out, or why it stopped |
| `ui/floor-tiles.component.ts` | The tiles behind a stage |
| `shared-util/.../stage-time.ts` (library) | "8:14", without AM or PM (DESIGN.md §3.1). It knows no domain word, so it is shared |
| `styles.css`, `talabat-web/DESIGN.md` | Old rules gone; §10 names the two skin colours of the rider that the boards draw |

### Tests

| File | What it proves |
|---|---|
| `after-the-order.spec.ts` (new) | Receipt, "Order again", list and strip, with the real router, shell and stores |
| `following-an-order.spec.ts` (new) | From the tray to the page of the order |
| `order-details.page.spec.ts`, `orders.page.spec.ts` | The new screens. The proofs on polling, backoff, a hidden tab, 409 and double taps stay |
| `design-tokens.spec.ts` | The scan now looks for `food-*` tokens, because board 62 writes "food" in its sentences |
| `testing/customer-app.ts`, `tray.spec.ts`, `cart` helpers | Doubles for the order services |
| `e2e/customer-order.spec.ts`, `e2e/support/test-data.ts` | A real order goes to "Delivered" through the backend's own command, then "Order again" fills the tray |

## 4. Tricky concepts and decisions

**A retry must not double the dishes.** "Add 2" is not idempotent: when the answer gets lost, nobody knows whether the
dishes arrived. So the store writes down a *goal* ("this tray should hold 2") before it adds. The next try reads the
server's tray and adds only the difference. The hard case is an empty tray: right after the failure it still reads as
empty, while the server is working on the lost request. Forgetting the goal at that moment would later give 4. The goal
is dropped only when dishes were seen on that tray and it is empty after that.

**Ask first, read again, then empty.** The two-kitchens question can stay open for minutes. If the dishes run out
meanwhile, "Start a new tray" would empty the old one for nothing. The menu is read once more after the answer. A gap of
one request remains, because the API can't swap a tray in one call. In that case the customer is told that their tray is
empty.

**The customer may be faster than the run.** Every navigation cancels a run by raising `visit`, with one exception: a
customer who opens the tray is where the run leads anyway. It goes on and still says what is missing.

**The two hours are a timer *and* a clock.** A timer stands still while a laptop sleeps, so the clock is read again when
the tab comes back. Nothing needs zone.js: `now` is a signal, and changing it renders the page.

**One source, many readers.** If the strip and the list both polled, there would be two requests for one answer. The
strip isn't shown where a page asks for itself, and its poller dies with it. Late answers are the trap: a page that was
left must not report any more, or an order that is over would come back. That is why `generation` goes up on destroy.

**A lost cancel isn't a failed cancel.** The page reads the order again. Cancelled: the sheet closes. Still `Placed`: "It
isn't cancelled yet". Not readable: "We don't know yet", until the next poll answers it.

**Unknown words from the API.** Reason codes and statuses go through maps with a neutral default. A code that is added to
the backend tomorrow shows a plain sentence today, never its name.

**What a screen reader hears.** One polite live region speaks when the status changes, never on the first load. A poll
doesn't move the focus, except when it removes the button that has it. Then the focus goes to the headline.

**Trade-offs not taken.** The list doesn't read the menu of every kitchen to grey its "Order again" beforehand. That
would be one request for each kitchen, so the tap finds out and says why.

## 5. Commit trail

| Commit | What it proves |
|---|---|
| `b108a86` test (red) | Following an order, tests 36 to 40 and 44 |
| `7c3e7c4`, `21b2fab`, `3deb85c` | The stage time, the sentences in core, the page: green |
| `7554f83` test (red) | Receipt, "Order again", list and strip, tests 39 and 41 to 43 |
| `72e25fc` | The same, green |
| `b2f298b`, `a0b0e57` | The live E2E follows a real order to the door |
| `test(customer): order again and the strip when things happen in between (red)` | The findings of the code review as failing tests |
| `fix(customer): keep order again and the strip true …` | The same, green |

No contract and no generated client changed.

## 6. Self-check questions

1. The answer to "add 2 dishes" is lost and the tray reads as empty. Why is it wrong to forget the goal now?
2. Why does `ActiveOrdersStore` have no request of its own, and what would go wrong if the strip also polled on `/orders`?
3. Which file would you change to keep "Delivered" green for three hours, and why is it enough?
4. Why is `order-stage.ts` in `core/` and `order-look.ts` in the feature?
5. An order was cancelled while cooking. Why is its ring half full on its page and empty in the list?
