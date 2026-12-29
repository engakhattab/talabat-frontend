# P7 board 46 technical walkthrough: "Show" points at the order

Board: [46](../design/otlob-2026-12/46-owner-show-points-at-the-order.webp) · Rules:
[`DESIGN.md`](../../talabat-web/DESIGN.md) §8.2 and §9 · Spec:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (D18, D19)

## 1. Domain and business intent

A *Restaurant Owner* must answer an *Order* before its *Acceptance Deadline*. The order bar names the oldest order that
waits, and "Show" brings its ticket forward. When the ticket was already on the screen, nothing visible happened, so the
button looked broken. Now a line stands around the ticket for two seconds.

| Decision | What it means here | Who enforces it |
|---|---|---|
| Board 46 | A 5px line, 4px away, at once, for 2s, then a fade of 400ms | `OrdersPage` counts, the ticket's stylesheet draws |
| Board 46 | Red in the last three minutes and when late | `waitingTime()`, the rule that the bar already uses |
| D18 | The time left is a help, not a rule | Only the Owner API decides if an order can still be accepted |
| D19 | "Show" opens New at this ticket | Unchanged |

## 2. Flow through the app

1. "Show 43" on the order bar calls `TicketRequest.show(43)` and opens `/orders`.
2. The effect of `OrdersPage` sees the request as soon as the orders are there. It clears the request and shows New.
3. `afterNextRender` runs when the ticket is in the page and visible. It moves the focus, scrolls, and then calls
   `pointAt(43)`.
4. `pointAt` sets the signal `pointedId` and starts one timer. The page passes `[pointed]` to that ticket only.
5. The ticket sets `data-pointed="true"`, and its stylesheet shows the line.
6. After two seconds `pointedId` is `null` again, and the stylesheet fades the line.

No request goes to the backend, and the loading, error, empty and data states of the board are the same as before.

## 3. File-by-file breakdown

- `features/orders/orders.page.ts` (changed): `pointedId`, its timer and `pointAt()`. The page owns this state because only
  the page knows that exactly one ticket has the line, and when that ticket is on the screen.
- `features/orders/order-ticket.component.ts` (changed): the input `pointed`, the computed `urgent`, and the line. The
  ticket still only shows what it is given.
- `core/orders/is-urgent.ts` (new): when an order is urgent. `WaitingOrders` (the bar) and the ticket (the line) both ask it, so
  they can't turn red at different moments. It is in `core`, because the layout and a feature use it.
- `order-bar-and-sound.spec.ts` (changed): nine tests through the real routes, stores and pages.
- `DESIGN.md` and the design report (changed): they no longer say that this isn't built.

Nothing changed in the shared `tal-ticket`: the Customer and Delivery apps have no "Show".

## 4. Tricky concepts and decisions

- **One timer, not two.** The timer counts the two seconds. The fade is a CSS transition from `opacity: 1` to `0`. With
  `transition: none` while the line is there, it appears at once and only its end is soft.
- **Why not one CSS animation of 2.4 seconds?** A second tap doesn't start a running animation again. An animation also
  starts again when a hidden column is shown, so the line could come back without a tap.
- **The line is a pseudo-element with `position: absolute`.** It takes no room, so nothing moves, and a screen reader finds
  nothing new. `pointer-events: none` lets a tap go through it.
- **`-9px`** is the gap of 4px plus the line of 5px. The column has a padding of 10px, so the line fits with 1px to spare.
  The corner is the ticket's radius plus the same 9px, so both curves stay parallel.
- **`z-index: 1`** puts the line over the shadow of the next ticket. The order bar (6) and the tabs (10) stay above it.
- **The colour is separate from the line.** `data-urgent` doesn't change when the line goes away, so a red line also fades
  in red.
- **Reduced motion needs no new rule.** `styles.css` already ends every transition at once for the whole app.
- **Leaving the page** clears the timer through `DestroyRef`. An accepted order moves to another column, and only a ticket
  in New can have the line.

## 5. Commit trail

1. `docs(design)`: the approved board and its rules.
2. `test(owner)`: nine tests that fail, because no ticket has a line.
3. `feat(owner)`: the line. The nine tests pass.
4. `docs`: the design documents say that it is built, and this walkthrough.

5. `refactor(owner)`: what the code review found. The bar and the line share one rule for red, and the test of the timer counts
   the timers that are left, so it doesn't know how the page stops its own.

The tests run without a real layout, so sizes, colours, the fade and the taps were measured in Chromium with stubbed API
answers: at 320, 768 and 1280px, right to left, late, and with reduced motion.

## 6. Self-check questions

1. Why does the time start inside `afterNextRender`, and not when "Show" is tapped?
2. What would the cook see if the transition was also active while the line appears?
3. Why does the page own `pointedId`, and not the ticket?
4. A cook taps "Show" and accepts the order one second later. Why is there no line in the kitchen column?
5. What would happen at the bottom of the ticket without `pointer-events: none`?
