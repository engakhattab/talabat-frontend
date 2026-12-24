# P6b-T7 technical walkthrough: the Delivery Agent app in the Otlob look

Ticket: [frontend #72](https://github.com/engakhattab/talabat-frontend/issues/72) · Spec:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) (D19 to D28, D33, D34, tests
47 to 55) · Boards: [66](../design/otlob-2026-12/66-first-agent-work.webp),
[67](../design/otlob-2026-12/67-first-agent-hard-moments.webp) · Decision: [ADR-0003](../adr/0003-adopt-otlob.md)

## 1. Domain and business intent

A *Delivery Agent* works with one hand, in the sun or on a dark staircase. So each screen answers one question, and the
answer is the largest thing on it. The code keeps the glossary (*Queue*, *Claim*, *Release*, *Availability*); the screen
says "Work", "Take it" and "Give this order back".

| Decision | What it means here | Who enforces it |
|---|---|---|
| D20 | Ready food first, then the oldest | Backend sorts. The UI never sorts |
| D21 | The list never moves by itself | UI only |
| D22 | "I have the bag" is `picked-up` and then `out-for-delivery` | The backend accepts each step only from the right status; the UI sends them in order, once |
| D23 | "I'm at the door" is known only on this phone | UI only. No API has it |
| D25 | A delivery that disappears is explained from History | Backend keeps the record; the UI words it |
| D26 | The map gets the building, street and city | UI. `mapLink()` has no parameter for anything else |
| D28, D33 | An order given back isn't in History, and an early ending has an empty ring | The API doesn't say more, so neither does the UI |
| Money | `orderTotal` is a bare number in the contract. The app adds "EGP" in one place, `CashPipe` | Owner's decision. Nothing is ever added up |

## 2. Flow through the app

### Taking an order

`/queue` → `authGuard` → `deliveryAccessGuard` → `QueuePage`. The page reads the *Queue* and the *Availability*. Every
`queuePollMs` it reads the *Queue* again. Two signals hold the result: `latest` is what the server sent, and `shown` is
what stands on the screen. `show()` merges them: a card that is still in the list gets fresh data in its old place, a card
that is gone turns grey, and `newCount` counts the rest for "Show 2 new". Only `showLatest()`, a tap, replaces `shown`.

"Take it" sends one `assign`. Then there are three answers:

1. **Yes** → read the Availability, go to `/active`.
2. **No**, with a typed code → say why, read again, and grey the card another agent took.
3. **No answer.** This isn't a no. The page asks `GET /deliveries/active` whether this agent now holds it. When that fails too, `unsureClaim` keeps the
   question open, and the first poll that works asks again.

When two agents tap at the same moment, the server refuses one with `ConcurrencyConflict`. That code only says "it
changed", so the page says "Another agent took it" only when the fresh list no longer has the delivery.

### Delivering it

`ActiveDeliveryPage` turns the server's `status` into a `step`:

| `status` | Step | The question | What moves it on |
|---|---|---|---|
| `Assigned` | `collect` | Where do I collect it? | Button, `arrived-at-restaurant` |
| `ArrivedAtRestaurant` | `counter` | Is this my bag? | Slide, two commands. While the kitchen cooks: "Wait for the bag" |
| `PickedUp` | `half-pickup` | One step is missing | Button, only `out-for-delivery` |
| `OutForDelivery` | `way` | Where does it go? | Button, no command: `DoorStore` |
| `OutForDelivery`, at the door | `door` | What do I take? | Slide, `delivered` |

`advance(action)` is the whole forward path: take the single slot (`begin`), send the commands of that action in order,
read the delivery again whatever happened, explain a failure, free the slot, move the focus to the heading.

### When the delivery disappears

`GET /active` answers 404 while a delivery is on the screen. `explainWhereItWent()` reads History and picks the truth:
*Delivered* → Work with "#35 is delivered". *Cancelled* → "Order #35 was cancelled" with the reason. Not in History after
this agent tried to give it back → "You gave order #35 back". Anything else → "isn't with you any more". The word
"cancelled" is written only when History says it.

It works too when the agent was on another screen, or the browser had closed the page: `LastDeliveryStore` remembers the
last delivery nobody explained yet.

## 3. File-by-file breakdown

All of it is in the Delivery app. `shared-ui` already had the slide, the ring, the ticket and the strip (T2), so no library
changed and the Customer app can't have moved.

### `core/`

- `door/door.store.ts`: remembers `{ agent, deliveryId }` in `localStorage`. Both are compared on every read, so the door
  of one delivery or one agent never opens for another. A browser that refuses storage still works until the page closes.
- `last-delivery/`: the id, order number, restaurant and status of the last delivery, for this agent only. Nothing about
  the customer. It is forgotten as soon as its end is on the screen.
- `storage/phone-storage.ts`: the only code that touches `localStorage`; the two stores check what comes out of it.
- `notices/queue-notice.ts`, `queue-notice.store.ts`: the message one screen leaves for Work is now a small object
  (heading, detail, kind), because a delivered order is a dark strip and the others are a card. The waiting message is a signal, so an answer that comes late also reaches a Work screen that is already open.

### `ui/`: used by more than one feature, and features may not import each other

- `cash.pipe.ts`: the one place that knows the currency. It formats through `MoneyPipe` of `shared-util`.
- `kitchen-stage.ts`: *Order Fulfillment* status → words, ring segments and ring state, with an answer for an unknown one.
- `ending-reason.ts`: reason code → the end of a sentence. An unknown code gives `null`, and the sentence simply ends.
- `map-link.ts`, `time-of-day.ts`, `icon`, `state-panel`, `stale-notice`, `scooter-drawing` components: small and shared.
- `failure-report-dialog.component.ts`: the four reasons as large choices. The note appears after a choice. It can't be
  closed while it sends, because a refusal would go unseen.
- Deleted: `delivery-status-copy`, `fulfillment-reason-copy`, `kitchen-status-copy`, `address-line`. The new files replace
  them.

### `features/`

- `queue/`: `queue.page.ts` (the two lists and the claim), `queue-card` (one card, taken or not), `availability-control`
  (the header with the switch).
- `active-delivery/`: the page, plus `step-header`, `address-block`, `ending-of.ts` (words for a delivery that is gone)
  and `step-notice.ts` (words for a refused step). These two are pure functions, so the page holds only the flow.
- `history/`: the page, `delivery-ending.ts` (status → words and ring), `history-days.ts` (neighbours of one day under one
  title, in the server's order).
- `auth/application.page.ts`, `not-found/`, `ui/access-unavailable`: the same states in the new look.

### `layout/`, `styles.css` and the live suite

- `delivery-shell.component.ts`: the page brings its own dark header now, so the brand bar became a quiet foot with
  "Sign out". It is still on every screen (specs/007, user story 3).
- `styles.css`: the skin of DESIGN.md §8.1. Only logical properties, only palette colours.
- `e2e-delivery/`: the same scenarios through the new screens, plus a half drag, a whole drag, two taps, Enter, the map
  link and the exact order of the commands.

## 4. Tricky concepts and decisions

- **A lost answer isn't a failure.** The command may have been saved. So nothing is sent again before the status was read.
  When even that read fails, `uncertain` stays set, and the next slide reads first and sends second.
- **Polls during a command are dropped.** Between `picked-up` and `out-for-delivery` a poll would show "half a pickup" for
  a moment, and after `delivered` it would find nothing and say the order is gone. Every command raises `commandCount`; a
  read that began under an older number throws its answer away.
- **The pickup survives a reload without any storage.** `PickedUp` on the server *is* the half pickup. The door is
  different: no status says it, so it is the one thing kept on the phone.
- **Not moving is more than not sorting.** A taken card keeps its full height, the row with "Show 2 new" has a reserved
  height, and "Not up to date since 8:29 PM" is written inside that row. The board draws a taken card smaller; that would
  pull the next "Take it" under the finger.
- **An empty list may change by itself.** There is nothing on it to tap.
- **Leaving during a command.** The agent may open History before the answer comes. The page is destroyed then:
  `destroyRef.destroyed` stops the navigation and the focus, and Work shows the message later.
- **Focus.** The control that was pressed is gone after each step, so the focus goes to the new `h1` (`tabindex="-1"`).
  A poll that only updates the kitchen moves no focus; `role="status"` reads the change.
- **Trade-off not taken:** guessing the ring of a failed order. It was at least picked up, but History doesn't say how far
  it got, and D33 prefers an empty ring to a guess.

## 5. Commit trail

1. `test(delivery): Work …` (red) → `feat(delivery): Work …`: D19 to D21, tests 47 and 48, the lost claim.
2. `test(delivery): one question per screen …` (red) → `feat(delivery): one question per screen …`: tests 49 to 54, the
   lost answers, the door and the disappeared delivery.
3. `test(delivery): History by day …` (red) → `feat(delivery): History by day …`: test 55, D27, D33.
4. `test(e2e): …`: the live suite on the new screens.
5. `test(delivery): simultaneous claims …` (red) → `fix(delivery): say who got a contested order …`: the findings of the
   review. Then this document.

## 6. Self-check questions

1. A poll returns `[C, A, D]` while the screen shows `A, B`. What does the agent see, and what happens on "Show 2 new"?
2. The answer to `picked-up` got lost. Which request goes out next, and why not `out-for-delivery`?
3. Why is the half pickup never written to `localStorage`, while the door is?
4. `GET /active` answers 404 and History has no record. Which two stories fit, and what does the screen say?
5. Which change to `mapLink()` would let the floor reach Google, and which test would fail?
