# P7-T4 technical walkthrough: saying no, the order bar and the sounds

Ticket: [frontend #89](https://github.com/engakhattab/talabat-frontend/issues/89) · Spec:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (D16, D19 to D23, D30, the tones
of D31, tests 23 to 30) · Boards: [31](../design/otlob-2026-12/31-owner-new-order.webp),
[38](../design/otlob-2026-12/38-owner-phone-and-upright-tablet.webp),
[39](../design/otlob-2026-12/39-owner-dishes-past-orders-and-windows.webp)

## 1. Domain and business intent

A kitchen can end an *Order Fulfillment* in two ways: a *Rejection* before *Acceptance*, and a *Cancellation* after it, until
the *Hand-over*. Both need a *Reason Code*. The other half of this ticket makes sure that no order waits unseen.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D16, D21 | Reject offers four codes, cancel three. `Other` needs a note, up to 500 characters | The server (`FulfillmentReasons`). The window only spares a round trip |
| D21 | The customer sees the reason and never the note. A refused request keeps the choice and the note | The server hides the note. The window says so |
| D22 | After "A dish ran out" the same window asks which one. Nothing turns off by itself | The app |
| D19 | A bar on every page while an order waits, red for the last three minutes and when late | The deadline is the server's |
| D20 | The bell: at once, every 20 seconds, then every 5. It stops when no order waits | The app |
| D30 | One strip at a time: a lost connection, then sound off. Paused goes between them in T6 | The app |
| D31 | A low tone after a minute without a connection, a high one when it is back | The app |

## 2. Flow through the app

### Rejecting

1. "Can't" on a ticket emits `refusal` with `'reject'`. "Cancel this order" behind the dots emits `'cancel'`.
2. `OrdersPage.refuse()` opens `RefusalDialogComponent` with the order and the step.
3. The person chooses a reason. Signal Forms checks that there is one, and the note.
4. `ActiveOrdersStore.refuse()` sends `POST /api/owner/orders/{id}/reject` (or `/cancel`) and returns one of three outcomes:

| Outcome | The window |
|---|---|
| `done` | closes, or asks which dish ran out |
| `overtaken` (a `409`, and the order has moved) | closes, and "Salma cancelled 41" opens |
| `failed` | stays open, keeps everything, and says what to do |

5. The store reads the board again. As in T3, only that read moves the ticket.

### The bar and the bell

`ActiveOrdersStore.orders` → `WaitingOrders` (which orders wait, the oldest, its time) → three readers: the order bar, the
tickets, and `KitchenSounds`. They share one clock, so the bar and the ticket never differ by a second.

"Show" puts the order's id into `TicketRequest` and goes to `/orders`. The board takes the request when its orders are there,
switches to New, and moves the focus to the ticket.

## 3. File-by-file breakdown

### `projects/owner/src/app/core`

- `orders/active-orders.store.ts`: `refuse()` beside `take()`. The two share "who was faster" and "read, then let go".
- `orders/refusal-step.ts`, `refusal-reason.ts`, `refusal-outcome.ts`, `kitchen-step.ts`: the types the store and the window
  share, one per file.
- `orders/waiting-orders.ts`: the waiting orders and the clock. `orders/waiting-time.ts` moved here from the feature, because
  the layout needs it and may not import a feature.
- `orders/ticket-request.ts`: "Show", kept until the board can do it.
- `sound/speaker.ts`: the only file that knows the browser's sound. It makes the tones and knows when it is blocked.
- `sound/sound.store.ts`: is this device heard? Not when muted, not when blocked.
- `sound/kitchen-sounds.ts`: when to play what.
- `storage/device-storage.ts`: may now also keep `sound`.

### `projects/owner/src/app/features/orders`

- `refusal-dialog.component.ts`: the window. Beside it, without Angular: `refusal-reasons.ts` (the codes of each action),
  `refusal-words.ts`, `refusal-problems.ts` and `refusal-problem.ts` (what to put right), `note-max.ts`, and
  `refusal-request.ts` and `refusal-draft.ts` (what the window gets).
- `ran-out-dishes.component.ts`: the second step. It reads the menu, and keeps only the dishes of the order.
- `order-ticket.component.ts`: "Can't", and the dots on every ticket after *Acceptance*.
- `orders.page.ts`: opens the window, and answers "Show".
- `has-agent.ts`: used by the ticket and by "Omar is freed".

### The rest

- `layout/order-bar.component.ts`: the bar, with short words for a phone.
- `layout/strips.component.ts`: "Sound is off". `layout/account-dialog.component.ts`: the switch.
- `layout/owner-shell.component.ts`, `styles.css`: a row for the bar, and "Sound on" in the header.
- `ui/dish-photo.component.ts`: the small photo. The menu page (T5) needs it too.
- `testing/fake-audio.ts`: the browser's sound for tests. It notes what was heard and when.
- `testing/kitchen-orders.ts`: the orders and answers that `order-board.spec.ts` had for itself, now shared.
- `saying-no.spec.ts`, `order-bar-and-sound.spec.ts`: tests 23 to 30.

## 4. Tricky concepts and decisions

- **Browsers block sound until a touch.** An `AudioContext` made before the first touch is `suspended`. `resume()` works only
  in or after a touch, so `Speaker` listens to every click and key until the context runs.
- **Never play into a blocked context.** Its clock stands still, so every note would be kept for "now" and all of them would
  sound together at the first touch. `play()` does nothing unless the context is running.
- **The bell counts from its last ring.** The board is read every 10 seconds, and each read runs the effect again. If the wait
  started again each time, a bell of 20 seconds would never ring.
- **The high tone needs the low one.** A connection away for ten seconds makes no sound. And an unread board isn't "back": it
  is another kitchen, or a session that ended.
- **The bar keeps its room on the board.** Otherwise the first order would push every ticket down under a finger, and answering
  the last one would pull them up. Only the orders page reserves it.
- **The screen reader doesn't hear the countdown.** The bar itself isn't live. A hidden status says "1 new order: 43, Hoda" and
  changes only when the words do.
- **The window may send while the board is old.** After a network failure the board is usually old as well. If the store
  refused then, as it does for `take()`, "Try again" would do nothing. The server checks the order anyway.
- **Escape is off while a request runs.** Closing would hide a refusal, and the note with it.
- **Browser Back closes every window, also a busy one.** The request still runs, and its answer matters. If it failed, or if a
  dish ran out, the window opens again with everything the person had filled in.
- **The window waits for the board, not only for the answer.** The first version closed at once and put the focus on a ticket
  that the next read removed. The keyboard focus was then nowhere. The review found it. The tests had missed it, because
  their reads answered in the same moment.
- **A switch moves after the server confirms.** `SwitchComponent` only asks. The page changes `checked`. "Done" waits for a
  running switch, or a dish could stay on sale and nobody would know.
- **A device can put its clock back.** `lastRing` would then be in the future and the bell silent for that long, so it never
  waits longer than one interval.

## 5. Commit trail

1. `test(owner): specify rejecting…`: 41 tests, all red. In T3 the dots were on accepted tickets only, and a test said so. Now
   every ticket after *Acceptance* has them, so that test checks that "It's ready now" isn't behind them.
2. `feat(owner): reject and cancel orders…`: they pass, with every older Owner test.
3. `fix(owner): …`: the findings of the code review, each bug with a test that failed first.
4. `docs(learning): …`: this file.

## 6. Self-check questions

1. The customer cancels while the cook writes a note. What happens when the cook presses "Reject 41"?
2. Why does `play()` check the state of the context, when the strip already says that sound is off?
3. Why does the bell use `lastRing` and not simply a timer that starts at each read?
4. Why are `WaitingOrders` and `waiting-time.ts` in `core` and not in `features/orders`?
5. What would a cook notice if the bar didn't keep its room on the board?
