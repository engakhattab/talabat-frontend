# Phase 7 gate: the Owner app against a real kitchen

Ticket: [#92](https://github.com/engakhattab/talabat-frontend/issues/92) · Design:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (tests 42 to 46) · Runbook:
[`customer-release-runbook.md`](../../talabat-web/docs/customer-release-runbook.md).

## 1. Domain and business intent

Each ticket was tested with a double in the place of the backend. The gate asks whether the *Restaurant Owner* can run a
kitchen on the real one: a *Customer* orders, the owner accepts, cooks and hands over, and says no with a reason. Then two
reviews read the whole phase, and this ticket fixes what they found.

| Rule | Who enforces it |
|---|---|
| Only the owner of a kitchen reads or changes it | **The backend** (404 for a kitchen that isn't theirs) |
| The customer learns the reason, never the note | **The backend** never sends the note; test 43 reads the raw answer to prove it |
| An order leaves the board at the *Hand-over*, not at the door | **The backend**; test 42 stops at `OutForDelivery` to see it |
| Old data is shown as old, and nothing can be sent from it (D31) | **The UI.** Only the device knows that it has lost the server |
| A kitchen that is paused or closed gets no orders | **The backend**; the test pauses and closes the kitchen, and puts it back |

## 2. Flow through the app

**A connection that comes back.** Before the gate, only the orders recovered:

1. The poll of `ActiveOrdersStore` fails. `failedAt` is set, so `staleSince` has a time, the strip shows, and every page
   turns its buttons off through `stale`.
2. A later poll works. `showOrders()` clears `failedAt` and adds one to `reconnects`.
3. The page that is open hears it in an `effect`: `MenuPage` calls `MenuStore.read()`, and `HistoryPage` reads the page on
   the screen, not page 1. Until now both turned their buttons on again over data from before the failure.

**A kitchen that is lost.** The poll gets `RestaurantNotFound` → `KitchenStore.reload()` → the kitchen isn't in the list →
the shell's `effect` closes every window. Choosing another kitchen is different: the old one is still in the list, so the
account window, where the choice is made, stays.

**The live suite.** `setStage()` reads the state of the kitchen and changes nothing. `openStage()` opens it. The tests run.
`clearStage()` ends the orders the suite left and, in a `finally`, puts the hours and the pause back.

## 3. File-by-file breakdown

| File | What and why |
|---|---|
| `owner/.../core/orders/active-orders.store.ts` | `failed` became `failedAt`: a kitchen whose first read fails now has a time for the strip. `reconnects` tells the pages. A read refused because the session ended isn't a lost connection. In `core`, because every page needs it |
| `owner/.../core/menu/menu-changes.ts` (new) | "Which dish ran out?" is part of `features/orders` and `MenuStore` of `features/menu`. Features never import each other, so the message goes through `core` |
| `features/orders/ran-out-dishes.component.ts`, `features/menu/menu.page.ts`, `features/history/history.page.ts` | One tells, the others read again |
| `layout/owner-shell.component.ts` | Closes the windows of a lost kitchen |
| `shared-ui/.../input.component.ts` | No `name="undefined"` on a field without a name. axe found it on the live page |
| `e2e-owner/`, `playwright.owner.config.ts` (new) | The live suite. `support/` has one file per thing it drives: the board, the kitchen, the customer, the stage |
| `e2e/support/bearer-boundary.ts` (new) | The check "a token goes only to its own API", shared with the Delivery suite |
| `.github/workflows/frontend-ci.yml`, `tools/frontend-ci.test.mjs`, the three Playwright configs | The live job runs the Owner suite. It makes no traces and uploads no HTML report, because both hold what was typed, passwords included |
| `package.json`, `CLAUDE.md`, the runbook | The commands and how to run them |

## 4. Tricky concepts and decisions

- **A counter, not an event.** `reconnects` is a signal with a number. An `effect` that reads it runs again when it changes,
  and needs no subscription to clean up. A boolean `connected` would also work until two changes fall between two renders.
- **A computed can hide a race.** When a 401 ends the session, the board is reset by its `linkedSignal`, and the error of
  the same request arrives after it. It then marked the *empty* board as failed, and one minute later the kitchen heard "connection
  lost" on a sign-in page. `keepOldOrders()` now asks first whether there still is a kitchen.
- **A test must not trust an empty screen.** The first version of test 44 looked for a deleted dish while the window was
  still open. An open window hides the page from role queries, so every dish looked deleted. It now waits for the window to close.
- **Windows are opened anew in every view.** The CDK chooses sheet or window when it opens, and reads the text direction once,
  when the app starts. Changing an open window shows something no person ever sees, so the test also loads the page right to left.
- **The suite changes a real kitchen,** so putting it back was tested too, with a deliberate crash in the middle of a run.
- **Left as it is:** when only the read of the menu fails and the orders still arrive, the last menu stays without a sign.
  A sign for that needs a board first.

## 5. Commit trail

1. `test(e2e)`: the helpers and the CI steps, failing; then the suite itself.
2. `test(shared-ui)`, `fix(shared-ui)`: the name of a field.
3. `ci`, `test(e2e)`, `docs`: what the standards review found.
4. `test(owner)`, `fix(owner)`: seven failing tests, then the five faults of the spec review.
5. `test(e2e)`: every column of the board and every window in every view.
6. `docs(learning)`: this file.

## 6. Self-check questions

1. Why does `HistoryPage` skip the new read while a page is being turned?
2. Why can't `RanOutDishesComponent` simply inject `MenuStore`?
3. The kitchen changes from A to B. In which case do the windows close, and in which do they stay?
4. Why does `setStage()` change nothing, and what would go wrong if `beforeAll` failed half-way through one function that did both?
5. Why is a Playwright trace of a sign-in a secret?
