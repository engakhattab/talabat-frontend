# P7-T3 technical walkthrough: the order board

Ticket: [frontend #88](https://github.com/engakhattab/talabat-frontend/issues/88) · Spec:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (D13 to D18, D23, D30, D31
without its tones, tests 14 to 22) · Boards: [30](../design/otlob-2026-12/30-owner-kitchen-counter.webp),
[31](../design/otlob-2026-12/31-owner-new-order.webp), [34](../design/otlob-2026-12/34-owner-states.webp),
[38](../design/otlob-2026-12/38-owner-phone-and-upright-tablet.webp),
[39](../design/otlob-2026-12/39-owner-dishes-past-orders-and-windows.webp)

## 1. Domain and business intent

The board shows the active *Order Fulfillments* of one kitchen, and moves each one on: *Acceptance*, cooking, ready. An
order leaves the board at the *Hand-over*, which the Delivery Agent does.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D13 | New is `AwaitingRestaurant`, In the kitchen is `Accepted` and `Preparing`, On the counter is `ReadyForPickup` | The server sends the status and the order of the list. The app only filters |
| D14 | The orders are read every 10 seconds, also in a hidden tab; the kitchen's state every minute | `ActiveOrdersStore`, `KitchenStore` |
| D15 | A ticket moves only when the server confirms. A failed step is never repeated | The server decides. `take()` sends once and reads the board again |
| D16 | "It's ready now" sends `mark-ready` from `Accepted` | The server allows that jump |
| D17 | One filled button in the kitchen: the agent who waits, or the order that has cooked the longest | The page, from the server's data |
| D18 | Past the *Acceptance Deadline* the ring is red, and the order can still be accepted | The deadline is the server's. The countdown only helps |
| D23 | Someone was faster: the app reads the order and says what happened | A `409` from the server |
| D31 | A lost connection keeps the last board, with its time and its buttons off | `ActiveOrdersStore` |

Left for later tickets: "Can't", cancelling, the order bar and all sound (T4), and pausing with its strip (T6).

## 2. Flow through the app

### Reading

1. The shell opens and shows `StripsComponent`, which injects `ActiveOrdersStore`. So the orders are read on every page.
2. An `effect` watches `KitchenStore.activeId`: the chosen kitchen, while there is a session. A new id reads at once.
   `null` stops everything.
3. `read()` calls `GET /api/owner/restaurants/{id}/orders/active` through the generated client.
4. The outcome goes to the shared poll scheduler. A success waits 10 seconds, a failure doubles the wait up to 60.
5. The page turns the store into one of these:

| Store | Page |
|---|---|
| no orders read yet | grey tickets |
| no orders read, and the last read failed | "We couldn't load your orders" and Try again |
| an empty list | All quiet, You're paused, Opens at …, or Not on the market yet |
| orders | the columns |
| orders, and the last read failed | the columns, grey, with the strip "Not up to date since 8:29" |

### A step

Tap on Accept → the ticket emits `accept` → `OrdersPage.take()` → `ActiveOrdersStore.take()`:

1. The order joins `running`. A second tap finds it there and does nothing.
2. `POST /api/owner/orders/{id}/accept`.
3. Whatever the answer is, the board is read again. Only that read moves the ticket.
4. The order leaves `running`.

A network failure puts "That didn't go through" on the ticket. A `409` reads the order: if its status changed, a window says
who was faster; if not, the ticket asks to try again.

## 3. File-by-file breakdown

### `projects/owner/src/app/core`

In `core` and not in the feature, because the strip needs the orders on every page and T4 adds the order bar and the sound.

- `orders/active-orders.store.ts`: the board, its freshness, and the steps.
- `orders/order-step.ts`, `orders/overtaken-step.ts`: the words the store and the page share.
- `kitchen/kitchen.store.ts`: `activeId`, the read every minute, and `resume()`.
- `reading/latest-read.ts`: reads of the same thing, of which only the newest counts. Both stores use it.
- `reading/answer-timeout.ts`: when an answer that never comes counts as a failure.
- `screen/keep-screen-on.ts`: the wake lock, for as long as its page lives.
- `time/ticking-now.ts`: the time as a signal, for countdowns.
- `windows/adaptive-dialog.ts`: a sheet on a phone, a window on a wider screen. It came out of the shell, because the board
  now needs the same choice.

### `projects/owner/src/app/features/orders`

- `orders.page.ts`: chooses the state, sorts the orders into columns, opens the window, and puts the focus back.
- `order-ticket.component.ts`: one ticket. It gets everything as `input()` and emits a step. It never calls a service.
- `waiting-time.ts`, `agent-progress.ts`, `is-agent-here.ts`: pure functions from an order to words.
- `quiet-board.component.ts`: a board without orders, and why.
- `board-skeleton.component.ts`: the first load.
- `overtaken-dialog.component.ts`: "Salma cancelled 41".

### The rest

- `layout/strips.component.ts`: the strips of every page. Now the connection; T4 and T6 add theirs.
- `layout/owner-shell.component.ts`, `styles.css`: a row for the strips under the header.
- `ui/icon.component.ts`: the dots and the scooter.
- `order-board.spec.ts`: tests 14 to 22 through the real routes.
- `testing/open-owner-app.ts`: doubles for the order calls, and `settle()` that works with faked timers.
- `owner-session.spec.ts`: the board now makes the "later call" itself, so the tests use it instead of a made-up one.

## 4. Tricky concepts and decisions

- **An old answer must not undo a step.** A poll may be on its way when the cook taps Accept. Its answer would show the
  order in New again. `createLatestRead()` therefore cancels the read before it, so only the newest answer counts.
- **Whoever waited for a cancelled read waits for the newer one.** Accept 41, then 42: the read after 42 replaces the read
  after 41. If 41 stopped being busy there, its old Accept could be pressed again. So `start()` lets everyone go only when
  the newest read has its outcome. The first version had this mistake, and the review found it.
- **`linkedSignal` for the board.** Its source is the kitchen's id. When the device changes to another kitchen, the board is
  unread in the same moment. An `effect` would come later and could show tickets of the wrong kitchen.
- **A request that never ends.** The scheduler waits for an outcome. On dead Wi-Fi there may be none for minutes, and the
  board would look fresh. After 20 seconds a read counts as failed, and so does a step. The step may still have reached the
  server, but the read after it shows that.
- **A failure belongs to a status.** The store keeps the status at the time of the failure. When a later read shows that the
  order moved after all, the message goes away without any clean-up.
- **All three columns are always in the page.** Under 1024px the stylesheet hides two. Turning a tablet needs no JavaScript,
  and `display: none` hides them from screen readers too.
- **The notches of a ticket** are painted in `--tal-color-canvas`. Each column sets that variable to its own tint, so the
  shared ticket needs no new option.
- **A page that is gone.** A step may end after the person went to the menu. The store finishes it, and the page checks
  `DestroyRef.destroyed` before it touches its own elements.
- **Focus.** The pressed button leaves with its ticket. If the focus fell back to `body`, the page puts it on the ticket in
  its new column, or on the page title. It doesn't scroll, because the next tap may already be on its way.
- **Faked timers and Angular.** Without zone.js Angular plans its next check with `setTimeout`. With faked timers
  `whenStable()` waits for ever, so `settle()` moves the clock by a millisecond until the app is stable.

## 5. Commit trail

1. `test(owner): specify the order board…`: 42 tests, all red.
2. `feat(owner): show the order board…`: they pass, with every older Owner test.
3. `fix(owner): keep every step running…`: the findings of the code review, each bug with a test that failed first.
4. `docs(learning): …`: this file.

## 6. Self-check questions

1. The cook taps Accept while a poll is on its way. Which answer decides where the ticket is, and why?
2. Why does the ticket stay busy after the `POST` has succeeded?
3. The order's deadline has passed. Why is Accept still enabled?
4. Why does `ActiveOrdersStore` live in `core` and not in `features/orders`?
5. What would happen without the 20-second limit when the Wi-Fi dies in the middle of a read?
