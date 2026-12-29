# P7-T2 technical walkthrough: the Owner app, sign-in and choosing a kitchen

Ticket: [frontend #87](https://github.com/engakhattab/talabat-frontend/issues/87) · Spec:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (D1, D7 to D12, tests 8 to 13) ·
Boards: [34](../design/otlob-2026-12/34-owner-states.webp),
[38](../design/otlob-2026-12/38-owner-phone-and-upright-tablet.webp)

## 1. Domain and business intent

This ticket opens the third app. A *Restaurant Owner* can sign in, choose the kitchen of the device, and move between four
pages. The pages are almost empty: T3 fills Orders, T5 Menu, T6 History and Hours.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D7 | The token goes only to `/api/owner` on the configured origin | `authInterceptor`, with the prefix from `OWNER_AUTH_OPTIONS` |
| D8 | No role, no restaurant, or a `403` on any call: "No kitchen on this account" | The Owner API authorizes. The app only chooses the page |
| D9 | One device is for one kitchen. Only its id is stored | `KitchenStore` and `DeviceStorage` |
| D10 | Four pages, each lazy | `app.routes.ts`, the bundle audit |
| D11 | Tabs on a phone, a rail from 768px | `styles.css` |
| D12 | The account button is an icon | The ID token has a role and no name |

A kitchen that isn't *Listed* gets no orders, but its owner may prepare the menu and the *Opening Hours*. Whether a kitchen
is *Open* comes from the server's `isOpen`. The app never compares the hours with a clock.

## 2. Flow through the app

### From the address to a page

1. `/menu` → `authGuard`. Without a session it starts the sign-in, with `/menu` as the return address.
2. `ownerAccessGuard` waits for the same session restore, then reads the role. No role → `/no-kitchen`.
3. `OwnerShellComponent` injects `KitchenStore`, and the store reads `GET /api/owner/restaurants` once.
4. The shell shows one of these, and the address stays `/menu`:

| The list | The shell shows |
|---|---|
| is loading | a spinner |
| failed | "We couldn't load your kitchen" and Try again |
| is empty | `/no-kitchen` |
| has one kitchen, or the stored one | the page |
| has several, none stored | "Which kitchen is this device for?" |

A page therefore exists only when `KitchenStore.chosen()` has a value. T3 to T6 can rely on it.

### When the session ends

The guards run only when somebody enters the shell, not between its pages. So the shell itself watches
`auth.isAuthenticated()`. When the token expires, a call gets a `401`, or a sign-out fails half way, it replaces the page with
"Your session has ended" and Sign in again. Sign-in then returns to the same address. The app never starts it by itself.

### A 403 on any call

Owner API → `problemDetailsInterceptor` (transport error) → `ownerErrorInterceptor` (typed `AccessDenied`) →
`OwnerAccessStore.refuse()` → an `effect` in the shell → `/no-kitchen`. An open window closes too. No page has to handle a `403`.

### Changing the kitchen

Account button → `AccountDialogComponent` → `KitchenStore.choose(id)` → the signal and `localStorage` → the header and the
tick change at once. The window stays open, so the person sees what they chose.

## 3. File-by-file breakdown

### `projects/owner/src/app/core`

- `access/owner-access.store.ts`: remembers a refusal. It knows nothing about sign-in, so an interceptor can use it.
- `access/has-owner-access.ts`: the role and the refusal together, in one place for both guards.
- `access/owner-access.guard.ts`, `access/no-kitchen.guard.ts`: the two sides of that question.
- `auth/`: the options for `core-auth` and the guard of `/signin-unavailable`, as in the Delivery app.
- `config/`: `ordersPollMs` and `restaurantPollMs`. T3 uses them; the config refuses to load without them.
- `errors/`: `OwnerErrorCode` and the interceptor that maps the transport error to it.
- `kitchen/kitchen.store.ts`: the list and the choice. In `core`, because the shell and every feature need it.
- `storage/device-storage.ts`: the only place that touches `localStorage`. Its key is a type, `DeviceSetting`, so storing
  something new is a visible change. T4 adds the sound setting.

### `layout`, `ui` and `features`

- `layout/owner-shell.component.ts`: the frame of the four pages, and the states before a kitchen is known.
- `layout/navigation.component.ts`: one list of links for every width.
- `layout/account-dialog.component.ts`: the kitchens and Sign out.
- `layout/access-frame.component.ts`: the bar and one narrow column. The routes outside the kitchen and the shell's early
  states share it. `access-shell.component.ts` puts a router outlet in it.
- `ui/kitchen-state.ts`: the words and the colour for a kitchen's state, used by the header and the list.
- `ui/kitchen-list.component.ts`, `ui/state-panel.component.ts`, `ui/icon.component.ts`: parts without data access.
- `features/*`: one lazy page each.

### Around the app

- `app.ts` and its test: the router outlet and the one alert above it.
- `bootstrap*.ts`, `main.ts`: the start of the app, and a readable page when `config.json` is missing.
- `src/testing/open-owner-app.ts`: opens the real app with a fake auth store and a fake client. T3 to T6 will reuse it.
- `styles.css`: the palette of the Customer app, with the Owner layout.
- `angular.json`, `tsconfig.json`, `package.json`, `frontend-ci.yml`: the app, its scripts and its CI steps.
- `core-auth/auth.interceptor.spec.ts`: the token rule with the Owner prefix. The code didn't change.

## 4. Tricky concepts and decisions

- **Two guards that can't loop.** `/no-kitchen` sends an owner to `/orders`, and `/orders` sends a refused person to
  `/no-kitchen`. Both ask `hasOwnerAccess()`, so they can't disagree. After a reload the refusal is forgotten and the server
  is asked again, because the control room may have connected a kitchen meanwhile.
- **Why the shell asks and not a guard.** A guard that waits for a request leaves a white screen. The shell can show a
  spinner, an error and a question.
- **One DOM for three layouts.** On a phone the rail has `display: contents`: it has no box, and the tabs and the account
  button become items of the shell's grid. From 768px it is a real column. There is no second hidden menu, and a screen
  reader hears each link once.
- **Cascade layers.** A rule outside a layer wins over every rule in a layer, whatever the selector. This caused three
  bugs that unit tests can't see: the rail kept its phone layout on a wide screen, the logo showed under the tabs, and the
  focus ring was plum on the dark rail.
- **200% zoom** halves the width in CSS pixels, so a 1280px tablet gets the tabs. No extra code is needed.
- **Buttons, not radios, for the kitchens.** With radios, an arrow key would choose a kitchen and leave the page.
- **Keyboard focus.** The button that chooses a kitchen disappears with its page, and the focus would fall to `<body>`. The
  shell moves it to `<main>`, but only after such a press, never on a normal load.
- **One message per trouble.** `app.ts` prints only a failed sign-out. Every other auth error has its own page, so nobody
  reads two alerts about it.
- **Storage can throw.** In a private window `localStorage` may refuse. The choice then lives as long as the page.

## 5. Commit trail

1. `test(owner)`: tests 8 to 13. They fail, because there is no app and CI doesn't name it.
2. `feat(owner)`: the app. The tests pass.
3. `ci(owner)`: scripts, CI steps and `CLAUDE.md`. The CI test passes.
4. `fix(owner)`: what the code review found, such as a session that ended on an open page and had no way back.
5. `docs(learning)`: this file.

## 6. Self-check questions

1. A signed-in owner has no restaurant. Which two parts of the app work together to show `/no-kitchen`, and what happens
   when they reload?
2. Why does `OwnerAccessStore` not read the role itself?
3. Which line decides that a stored kitchen is no longer valid, and what does the person see next with one kitchen left?
4. Why would `.tal-owner-rail { display: contents }` outside `@layer components` break the tablet layout?
