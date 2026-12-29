# P7-T6 technical walkthrough: hours, pause and past orders

Ticket: [frontend #91](https://github.com/engakhattab/talabat-frontend/issues/91) · Spec:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (D14, D15, D27 to D31, tests 36 to
41) · Boards: [33](../design/otlob-2026-12/33-owner-hours-pause-history.webp),
[38](../design/otlob-2026-12/38-owner-phone-and-upright-tablet.webp),
[39](../design/otlob-2026-12/39-owner-dishes-past-orders-and-windows.webp)

## 1. Domain and business intent

A kitchen can be closed to customers for two different reasons. The *hours* are the plan for every day. A *pause* is a decision
for now, and it lasts until somebody ends it. The app keeps them apart, because the way back is different: wait or change the
hours, or tap "Start taking orders".

| Decision | What it means here | Who enforces it |
|---|---|---|
| D27 | Pausing is one tap. The strip stays on every page until the kitchen takes orders again | The server keeps the pause. The app only shows it |
| D28 | Any two different times can be saved, past midnight too | The server refuses equal times (`InvalidOpeningHours`) |
| D28 | "Saved. You're closed now" | The server's `isOpen`. The app never compares the hours with its own clock |
| D28 | The description can be changed. The pickup address is read-only | The API has no owner call for the address |
| D29 | 20 past orders a page, with the real total | The server pages and counts |
| D30 | One strip at a time: lost connection, then paused, then sound | The app |
| D15 | Nothing is assumed, and nothing is repeated by itself | The app |

## 2. Flow through the app

### Pausing

1. "Pause orders" is in the header of the board (from 768px) and on the Hours page. Both call `KitchenStore.setPaused(true)`.
2. The store marks this kitchen as switching, so a second tap does nothing, and sends the request.
3. The answer is the whole kitchen. `show()` puts it in the store, and everything that shows the state follows: the tag, the
   strip, the empty board and the Hours page.
4. The store reads the kitchen again (D14).

### When the answer doesn't come

A failed request doesn't mean that nothing happened. The change may be saved and only its answer lost. So `change()` reads the
kitchen after a failure too, and then:

| The read says | What the person sees |
|---|---|
| The change is there | It is saved. No error |
| The change isn't there | "That didn't go through. Try again." |
| The read fails too | The same error, until a later read shows the change |

The pause compares `isPaused`. The hours and the description do the same in `KitchenSettingsStore`, with an `isDone` function for
each.

### Saving the hours

| Outcome | The page |
|---|---|
| `saved`, open | "Saved. You're open till 1:00 AM" |
| `saved`, but closed now | The window "Saved. You're closed now", with a way to change the hours |
| `saved`, paused or not listed | "Saved." The hours are not why customers can't order |
| `equal-times` | "It can't close at the time it opens." under "Closes", until a time changes |
| `failed` | The times stay in the fields, with the error above the button |

If the person has left the page, a failure waits in `KitchenSettingsStore.missed` for the next visit. It belongs to one kitchen and
one part, so it never shows for another kitchen, and trying again removes it.

### Past orders

`HistoryPage` reads page 1 when it opens and when the kitchen changes. "Older" and "Newer" keep the page on the screen until the
next one has arrived. After that the focus goes to the title, so the new page starts at its top. A tap opens
`PastOrderDialogComponent` with the order that the list already has, so it needs no request.

## 3. File-by-file breakdown

All under `projects/owner/src/app` unless said otherwise.

### `core`

- `kitchen/kitchen.store.ts`: the pause, the details of the kitchen, and `change()`, which every change of the kitchen uses.
- `orders/active-orders.store.ts`: `stale`, one name for "the connection is lost, so nothing can be sent".
- `orders/reason-words.ts`: the words for every reason code. The board and the history share them.
- `page/inject-refocus.ts`: puts the focus back after a control has gone or was disabled.

### `layout` and `ui`

- `pause-button.component.ts`: "Pause orders" in the header of the board.
- `strips.component.ts`: the paused strip, in its place in the order of D30.
- `owner-shell.component.ts`: the order bar now stays visible on every long page, not only on the menu.
- `ui/failure-note.component.ts`: the one look of "That didn't go through".

### `features/hours`

- `hours.page.ts`: the four cards, the loading and error states, and the failures that came late.
- `pause-card`, `hours-card`, `about-card`: one card each. `closed-now-dialog`: the window after saving.
- `kitchen-settings.store.ts`: saves the hours and the description, and turns each answer into a `SaveOutcome`.
- `to-hours-draft.ts`, `to-opening-hours.ts`: between the times of the API and the times of the fields.

### `features/history`

- `history.page.ts`: the list and its pages. `past-order-dialog.component.ts`: one order.
- `past-order-words.ts`: how an order ended, in words. `placed-at.ts`: "Yesterday, 9:14 PM".

### Shared and tests

- `shared-ui` `InputComponent`: the type `time`.
- `pause-and-hours.spec.ts`, `past-orders.spec.ts`: the pages through the real routes.
- `testing/open-owner-app.ts`: the new calls of the API.

## 4. Tricky concepts and decisions

- **The end of the day has no place in a time field.** The API sends "23:59:59.9999999", and the field can only hold "23:59". If
  the app sent back what the field shows, saving a new opening time would also move the closing time. So a time that nobody
  touched goes back exactly as it came.
- **The fields follow the server until the person types.** The kitchen is read every minute, and each read is a new object.
  `known` is a `computed` with its own `equal`, so equal hours stop there. The `linkedSignal` then keeps what was typed, and
  takes the hours of the server only when nothing was.
- **"Saved. You're open till…" is a `computed`, not a text.** As a text it stayed on the page after a pause, and it was wrong.
- **The switching state is a set of kitchens.** With one flag, a slow pause of one kitchen swallowed a tap for another.
- **A failure ends when it isn't true any more.** When a read shows the wanted state, the failure is forgotten. Otherwise it
  would come back later, when somebody else ended the pause.
- **Focus moves, but the page usually doesn't.** `injectRefocus` moves the focus only if it was lost, and without scrolling,
  because the next tap may already be on its way. A new page of history is the exception: it scrolls to its top.
- **The device writes the time fields in its own language.** On a device set to Arabic they show Arabic digits. The line below
  repeats the hours in the app's words, and says when the kitchen closes on the next day.
- **"Today" follows a clock.** A tablet stays on all night. The rows depend on the date, so they change at midnight without a
  request.
- **"Handed over" isn't "Delivered".** The kitchen's part ends when the agent takes the bag. The window says what is known: still
  on its way, delivered, or not delivered.
- **Who ended an order comes from the server.** A cancellation has `cancelledBy`. A rejection has no name, so the app says "You
  rejected it", as the board does, even if the control room did it for the kitchen.

## 5. Commit trail

1. `test(owner): specify the pause…`: the tests, red.
2. `feat(owner): pause, change the hours…`: they pass, with every older Owner test.
3. `fix(owner): …`: the findings of the code review. Ten tests failed first.
4. `docs(learning): …`: this file.

## 6. Self-check questions

1. Why does the app read the kitchen again after a request that *failed*?
2. The hours are 10:00 AM to 1:00 AM. Which part of the code decides whether the kitchen is open at 12:30 AM?
3. What would go wrong if `toOpeningHours` always sent the times of the fields?
4. A kitchen is paused, and its owner saves new hours. Why is there no "You're closed now" window?
5. Why does a failure that came late remember its kitchen?
