# P7-T5 technical walkthrough: the menu

Ticket: [frontend #90](https://github.com/engakhattab/talabat-frontend/issues/90) · Spec:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (D10, D15, D24 to D26, D31, tests
31 to 35) · Boards: [32](../design/otlob-2026-12/32-owner-menu.webp),
[38](../design/otlob-2026-12/38-owner-phone-and-upright-tablet.webp),
[39](../design/otlob-2026-12/39-owner-dishes-past-orders-and-windows.webp)

## 1. Domain and business intent

A dish has two states that are easy to mix up. *Unavailable* means "not now": customers still see it but can't order it, and one
tap brings it back. *Removed* means gone for good. The page makes the first one quick and the second one slow.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D24 | The switch calls the server at once. Ten seconds to undo, with the opposite call | The server keeps the state. The ten seconds exist only in the app |
| D24 | A dish keeps its place until the strip ends, then goes to its group | The app |
| D25 | Name, "What's in it" and price are required. A taken name shows under the name | The server (`ProductRequest`, `DuplicateProduct`). The form only spares a round trip |
| D26 | Deleting asks first and offers "Turn it off" | The app |
| D15 | A dish changes only when the server has confirmed it, and nothing is repeated by itself | The app |
| D31 | With a lost connection the last menu stays, greyed, with its buttons off | The app |

## 2. Flow through the app

### One route, three addresses

`/menu`, `/menu/new` and `/menu/5` are one route with a matcher (`core/page/menu-address.ts`). The router keeps the same
`MenuPage` while the address changes, so the list keeps its scroll and its undo. The page turns the address into a `panel`:
nothing, an empty form or a dish. A dish that isn't on the menu sends the person to `/menu`, which says so. The stylesheet decides where the panel goes: beside
the list from 1024px, instead of it below that.

### Turning a dish off

1. `DishCardComponent` emits `switched(false)`. `SwitchComponent` doesn't move yet.
2. `MenuStore.turn()` marks the dish as running and sends `POST …/products/9/mark-unavailable`.
3. The server confirms. The store changes the dish and starts an `UndoOffer` of ten seconds.
4. `groups` puts the dish of the offer where it was **before** the switch. When the offer ends, it uses the real state, and the
   dish moves to "Off now".

| Meanwhile | What happens |
|---|---|
| Undo, or the same switch again | The opposite call. The strip leaves and the dish stays where it is |
| Another dish is switched | Its strip replaces the first one, and the first dish goes to its group |
| Undo fails | The strip stays with ten new seconds, and the dish says "That didn't go through" |
| Any change fails | The store reads the menu again, because the change may have gone through and only its answer was lost |
| The person opens another page | The undo goes on. The strip, and a failure that came later, are there when they come back |
| Somebody else deleted the dish (`ProductNotFound`) | The page says so and reads the menu again |

### Saving a dish

`DishEditorComponent` checks the three fields with Signal Forms, then calls `MenuStore.save()`. The answer is a `SaveOutcome`:

| Outcome | The form |
|---|---|
| `saved` | closes, and the focus goes to the dish |
| `duplicate` | "You already have a dish called Hummus." under the name, until the name changes |
| `gone` | closes, and the menu says which dish isn't there any more |
| `failed` | keeps everything and says what to do |

### Reading

The page asks `MenuStore.read()` on every visit and when the kitchen of the device changes. The store reads through
`createLatestRead`, as the orders do: only the newest read counts. The page shows a skeleton, an error with "Try again", the
empty menu with its message, or the dishes. When a later read fails, the last menu stays.

## 3. File-by-file breakdown

### `projects/owner/src/app/features/menu`

- `menu.page.ts`: the list, the panel and the strip; what the header shows; and where the keyboard focus goes.
- `menu.store.ts`: one for the whole app, so an undo outlives the page. It holds the dishes, the undo and every call.
- `dish-card.component.ts`: a row on a phone and a card from 768px, from the same elements.
- `dish-editor.component.ts`: the form. `delete-dish-dialog.component.ts`: the window. It gets two functions and
  not the store, so it can only delete this dish or turn it off.
- `undo-strip.component.ts`, `menu-skeleton.component.ts`: only show things.
- `dish-draft.ts`, `save-outcome.ts`, `undo-offer.ts`, `delete-request.ts`: the types they share.

### `projects/owner/src/app/core` and `layout`

- `core/page/page-head.ts`: what a page puts into the header of the shell. The header stands above the order bar, so a page
  can't draw there. A phone shows the title of the dish and a way back there.
- `core/page/menu-address.ts`: the matcher. It is in `core`, because the routes are in the first bundle and may not
  import a feature.
- `core/windows/rail-width.ts`: the width where the tabs become the rail, for the windows and the strip.
- `core/config/owner-url-keys.ts`, `owner-urls.ts`: the address of the photos.
- `layout/owner-shell.component.ts`: the header on the menu too, the way back, and the height of the menu page.

### Shared

- `ui/dish-photo.component.ts`: builds the address of a photo. The size is now the caller's, so
  `ran-out-dishes.component.ts` passes its own.
- `core-config`: an app may own addresses, checked as strictly as the API's. It still knows no app.
- `shared-ui` `InputComponent`: `prefix` ("EGP") and `keyboard`. It knows no price.

### Tests

- `menu.spec.ts`: the menu through the real routes and pages.
- `testing/open-owner-app.ts`: the three new calls and the address of the photos.

## 4. Tricky concepts and decisions

- **Photos live on another server.** The Owner API sends `/images/catalog/…`, a path of the Customer API. An `<img>` with that
  path would ask the Owner app itself and get nothing. So the runtime config has `photosBaseUrl`. Every environment must
  set it, or the app refuses to start.
- **"No photo yet" is only for a dish without one.** A photo that didn't load leaves a quiet block, because the dish has one.
- **A `linkedSignal` runs again when its source reads something new, even if the result is equal.** The form followed
  `this.dish()?.id` directly. Switching the open dish made a new object with the same id, and what the person had typed was
  gone. A test caught it. The id is now a `computed`, which stops equal values.
- **A form for each dish.** `@for (key of [panel.key]; track key)` creates a new editor for another dish. Reusing it would keep
  the "touched" state and the messages of the one before.
- **The strip never lies on a switch.** It is `sticky` with a white floor of its own, so it has its place at the end of the list.
  When it appears, the switched dish scrolls clear of it.
- **The order bar stays visible.** From 1024px the page is as high as the screen, and the list and the form scroll by
  themselves. Below that the bar is `sticky`. On a screen lower than 480px, such as a tablet at 200% zoom, the tabs let go
  and wait at the end of the page, because the bar, the strip and the tabs together would leave no room for the menu. The nav
  element is inside another component, where the shell's styles don't reach, so the shell sets a CSS variable that it reads.
- **Why not `resource()`.** Its value is gone when a new read fails, and a confirmed switch can arrive while a read is running.
  That read began before the switch and would bring the old state back, so the store begins it again.
- **A read settles what was open.** If the menu shows that a "failed" switch did go through, the message leaves. If somebody else
  changed the dish of the strip, the strip leaves, because its "Undo" would do nothing or the wrong thing.
- **The seconds are not read aloud.** A hidden status says "Lentil Soup is off" once. The countdown is hidden from it.
- **An answer can come after the page has moved on.** If the person opened another dish, a failed save is said above the list,
  and a late success doesn't take them away from the dish they are reading.
- **A price has a point and never a comma.** "1,000" could be a thousand or one, so the form refuses it.

## 5. Commit trail

1. `test(owner): specify the menu…`: the tests, red.
2. `feat(owner): run the menu…`: they pass, with every older Owner test.
3. `fix(owner): …`: the findings of the code review, each bug with a test that failed first.
4. `docs(learning): …`: this file.

## 6. Self-check questions

1. Why does `groups` look at the undo offer, and not only at `isAvailable`?
2. What would the cook lose if `/menu` and `/menu/:dish` were two routes?
3. Why does the countdown stop while an undo waits for the server?
4. Why does the delete window get functions and not `MenuStore`?
5. The kitchen's owner opens `/menu/5` from a bookmark, but the dish was deleted yesterday. Which part of the code decides what
   they see?
