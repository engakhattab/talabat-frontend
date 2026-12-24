# P6b-T4 technical walkthrough: the tray, one page and a column

Ticket: [frontend #69](https://github.com/engakhattab/talabat-frontend/issues/69) · Spec:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) (tests 28 to 35) · Boards:
[61](../design/otlob-2026-12/61-first-tray.webp),
[64](../design/otlob-2026-12/64-first-problems-and-states.webp),
[65](../design/otlob-2026-12/65-first-wide-screen.webp) · Decision: [ADR-0003](../adr/0003-adopt-otlob.md)

## 1. Domain and business intent

A *Customer* used to look at the *Cart* on one page and do the *Checkout* on another, and heard only at the last tap that
a dish was gone. Now the dishes, the door and the money are on one ticket, and the tray knows today's menu before anybody
taps "Send". On a wide screen the same tray stands beside the kitchen.

Users read "tray". The API and the code say `cart`, because that is the word of the domain (`CONTEXT.md`).

| Decision | What it means here | Who enforces it |
|---|---|---|
| D8 | Another address is for this order only. The default never changes here | UI keeps the choice; the backend checks the address |
| D9 | No address yet: the way to "Where's your door?" takes the place of sending | UI; the backend needs an address id |
| D10 | The cart and the menu are read again each time the tray opens. "Ran out" and "closed" block sending | UI shows early; the backend refuses with a `422` |
| D11 | A column from 1280px: always beside a kitchen, in the market only while the tray holds something | UI |
| Two kitchens | One tray holds one kitchen, so another kitchen's dish asks first | Backend (`CrossRestaurantCart`) |
| Test 34 | A lost answer never leads to a second order by accident | **UI only**, see section 4 |

The UI adds up no money. Every amount on the ticket is the text of an amount the API sent.

## 2. Flow through the app

### Opening the tray

```text
/cart → authGuard → profileGuard → TrayPage → TrayComponent (place="page")
/restaurants/7 at 1280px → CustomerShellComponent → @defer → TrayColumnComponent → TrayComponent (place="column")
                                          both ↓
TrayStore.open() → CartStore.readAgain()  → CartApiService.getCart
                 → TrayMenuStore.read(7)  → CatalogApiService.getRestaurantMenu
  → lines, closedWords, step (computed) → template
```

`/checkout` is a redirect to `/cart`, so old links work. Its guard had nothing left to check.

`step` is the heart of the page. It answers one question, "what is the next thing to do?", with exactly one of: `sending`,
`blocked` (with the words), `try-again`, `add-address`, `send`. The template shows one button for all of them.

The view states are: grey shapes, "We couldn’t load your tray", "Your tray is empty", the ticket, and "We don’t know if it
was sent". A menu that doesn't load is not an error here: there are no photos, and the server decides.

### Sending

```text
"Send to the kitchen EGP 465"
  → step is `send` and ready (no change under way, no read under way, amounts not out of date)?
  → UnansweredOrderStore.note(customer)       written BEFORE the request
  → CartStore.whileLocked(checkout)           nothing on the tray may change now
      201            → cross out → forget the one-time address → /orders/35 → empty the tray
      4xx            → cross out → say why, read cart, menu and profile again
      no answer, 5xx → the note stays → "We don’t know if it was sent" → "See your orders"
```

### Another address

`AddressSheetService.open()` loads the sheet lazily. "Change" on the ticket and "Deliver to" in the header open the same
one. `DeliveryAddressStore.selected` is the chosen address, else the default, else the first. Both places read it.

## 3. File-by-file breakdown

### Where does a shared tray live?

This was the first question of the ticket. The tray is a feature with its own page. The kitchen page is another feature,
and features never import each other. The answer is that **the shell places the column, not the kitchen page**. The shell
belongs to the app, and an app may use its features. What more than one feature reads lives in `core/`.

### `app/features/tray` (new)

| File | What it does |
|---|---|
| `tray.store.ts` | The rules: the lines, the next step, sending, refusals. It is `providedIn: 'root'`, so the page and the column can't disagree |
| `components/tray.component.ts` | The whole tray. `place` changes the title row and the paddings, nothing else |
| `components/tray-line.component.ts`, `tray-shapes.component.ts` | One dish; the loading shapes. Inputs and outputs only |
| `tray.page.ts`, `tray-column.component.ts` | Two thin frames. The column reads the tray again after every navigation, because it stays on the screen |
| `tray-line.ts` | The type of a line |

### `app/core`

| File | What it does, and why it is in `core` |
|---|---|
| `cart/cart.store.ts` | Counts changes, joins reads, knows when its amounts may be old, and can be locked. Sentences no longer say "cart" |
| `cart/tray-menu.store.ts` (new) | Today's menu for the tray, and the photos for the question about two kitchens |
| `placed-order/unanswered-order.store.ts` (new) | The note "sent, no answer", one for each customer |
| `placed-order/settle-unanswered-order.ts` (new) | Crosses it out after the customer looked. The shell calls it, because it watches every page |
| `delivery-address/*` (new) | The choice for one order, the sheet with its two questions, and how an address is written |
| `cart-entry/*` | The question about two kitchens as on board 61: a sheet on a phone, a dialog on a wide screen |
| `errors/*` | Three more typed codes, `isUnclear()` and `adviceFor()` |
| `profile/profile.store.ts` | A saved address is shown even when the read after it fails |
| `kitchen/open-state-copy.ts`, `viewport/wide-layout.ts` | Moved here, because a second feature needs them |

### `app/layout`, catalog, styles

| File | What changed |
|---|---|
| `layout/customer-shell.component.ts` | The column in an `<aside>`; no header and no tabs on a phone's tray page |
| `layout/tray-column-room.ts` (new) | When there is a column |
| `layout/header.component.ts` | "Deliver to" is a button; the tray button leaves while the column is there |
| `layout/routes.ts`, `page-scene.ts` | One route, one redirect, one more scene |
| `features/catalog/pages/*` | The page width beside the column; the kitchen's own bar stays below 1280px |
| `styles.css` | `.tal-page-width`: one rule in place of five copies |

Deleted: `features/cart/**`, `features/checkout/**`, `core/guards/checkout.guard.ts` and their specs.
`ui/address-form-modal.component.ts` stays as it was, because the profile page uses it until T6.

### Tests

| File | What it proves |
|---|---|
| `app/tray.spec.ts` (new) | Tests 28 to 35 and the acceptance criteria, through real routes, shell and stores. Only the generated services, the breakpoint and the auth store are doubles |
| `app/testing/customer-app.ts` (new) | The harness T3 wrote inside its spec, now shared. Its fake server outlives a "reload", as the real one does |
| `e2e/customer-order.spec.ts` | The whole way against the real backend, with a real `422` |

## 4. Tricky concepts and decisions

**Write the note first.** If the note were written when the answer gets lost, a reload in the middle of sending would lose
the question too. So it is written before the request, and only a clear answer crosses it out. "Unanswered" is the normal
state, and an answer is the exception that ends it.

**A 5xx is not a no.** The server may have saved the order and failed afterwards. Only a 4xx says that nothing happened.
`isUnclear()` puts that rule in one place.

**A full tray proves nothing, for a while.** After a lost answer the customer opens their orders, and the tray is read
again. If it is empty, the order arrived. If it is full, maybe the server is still working. The first version crossed the
note out at once, and the review found the hole. Now a full tray counts only 30 seconds after sending, and it is read once
more by itself when that time is up.

**Why the UI has to be this careful.** The backend's cart has no version number, so two overlapping checkouts could both
succeed. The client makes that very unlikely. Only the server can make it impossible.

**Beyond one tab.** The note is in `localStorage`, because a phone closes tabs. It is a number and a time, not a token or a
name. The `storage` event tells the other open tabs. While tab A is sending, tab B says "We don’t know if it was sent" for
a moment. That is true for tab B, and it keeps the second button away.

**The amount on the button is the amount sent.** `ready` is false while a change or a read is under way or when an answer
got lost. The button keeps its place and shows a spinner in place of the amount. When the customer comes back to the tab
(`visibilitychange`), the tray is read again, because another tab may have changed it.

**"+1" and not "3".** The page and the kitchen's card show the same dish. If both sent an absolute number, two taps could
send the same one twice. `changeQuantityBy()` works out the number when it is that tap's turn.

**A refusal belongs to something.** "Cairo Grill has closed" must not close Nile Pizza, and "Ran out" must not stick to a
dish that was taken off and added again. So a refusal carries its kitchen, and a dish that leaves takes its refusal along.

**A choice needs an end.** `chosenId` is a `linkedSignal` whose source is the customer: another customer, and it starts at
`null`. It is also forgotten when the order is sent, or found to have arrived.

**Saving an address twice.** The phone goes first, because a `PUT` with the same number does no harm. The address goes
second. If its answer gets lost, the next try reads the profile and looks for the same door before it sends anything.

**One button for five steps.** With one `<button>` for each `@if` branch Angular would destroy the focused one after each
step. One element with changing words keeps the keyboard where it is. It uses `aria-disabled`, because a `disabled` button
loses the focus.

**Where does the focus go when a dish leaves?** `keepFocus()` remembers the last control and its row. After a render it
looks: is that control gone, and is the focus on `<body>`? Then the next row gets it, or the title. It never takes the
focus away from something else.

**A page that doesn't jump.** For a second after loading nobody knows if the tray holds anything. If the column appeared
then, the market would jump (a layout shift of 0.19 in the browser). A yes or no in `localStorage` keeps its room from the
start (0.001).

**Lazy, but in the shell.** `@defer (on immediate)` keeps the column out of the main bundle. The bundle audit would fail
otherwise.

**`<bdi>` for what people write.** On a page that runs from right to left, "14, 26 July Street" turned into
"July Street 26 ,14". `<bdi>` gives the text its own direction.

**Trade-offs not taken.** No automatic second try after a lost answer. No optimistic amounts. No "Clear Cart": the boards
don't have it, and each dish can be taken off.

## 5. Commit trail

| Commit | What it proves |
|---|---|
| `test(customer): share the app harness …` | A move; T3's tests stay green |
| `test(customer): describe the tray … (red)` | Tests 28 to 35 fail. The specs of the two old pages leave here, and the commit names the decisions |
| `refactor(customer): move the words of a kitchen …` | A move |
| `feat(customer): know the tray's menu …` | The stores in `core` |
| `feat(customer): ask about two kitchens …` | Test 33 |
| `feat(customer): send the tray from one page` | The page; two old features deleted |
| `feat(customer): stand the tray beside the page …` | Test 35 and the header |
| `fix(customer): remember an unanswered order …` | Found in the browser. The tests failed first |
| `test(e2e): send the tray from one page` | The same proofs, live |
| `fix(customer): settle an unanswered order …` | Found in review. The tests failed first |
| `refactor(customer): drop what only the old cart page used` | Dead methods |
| `docs(learning): …` | This walkthrough |

## 6. Self-check questions

1. Why is the note written before the request, and what would a reload show if it were written after the error?
2. A `409` and a `503` both mean "it did not work". Why does only one of them take the send button away?
3. Why does the shell place the column, and not the kitchen page?
4. After a lost answer the tray is read again and still holds the dishes. What do we know after 5 seconds, and what after 30?
5. What would a keyboard user notice if each step had its own `<button>`?
