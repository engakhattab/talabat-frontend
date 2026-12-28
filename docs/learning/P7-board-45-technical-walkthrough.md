# P7 board 45 technical walkthrough: the states before a kitchen is open

Follows [frontend #87](https://github.com/engakhattab/talabat-frontend/issues/87) (T2) · Board:
[45](../design/otlob-2026-12/45-owner-at-the-door.webp), and [34](../design/otlob-2026-12/34-owner-states.webp) for the two
pages that share its frame · Spec: [`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md)
(D7 to D10)

## 1. Domain and business intent

T2 built some states of the Owner app that no board showed. The project's rule is to draw first, so board 45 was drawn and
approved, and this change makes the app look like it.

| Decision | What it means here | Who enforces it |
|---|---|---|
| Board 45 | The logo on floor tiles at night, then a white sheet, on every page before a kitchen is open | `AccessFrameComponent`, `styles.css` |
| Board 45 | When a working device falls out, it says that new orders don't ring | `NoRingNoteComponent`, and the words of "You're signed out" |
| Board 34 | "No kitchen on this account" and "Which kitchen is this device for?" keep their words | Only their frame changed |
| D8 | Who may enter hasn't changed | The Owner API. The app only chooses the page |

The warning is a business rule, not decoration. A *Restaurant Owner* must answer an *Order* before its *Acceptance
Deadline*. A tablet that lost its session is silent, and a quiet kitchen looks the same as a kitchen without orders.

## 2. Flow through the app

Two shells use the same frame:

| Where | State | Heading |
|---|---|---|
| `/signin-callback` | waiting for Identity's answer | "Signing you in" |
| `/signin-callback` | the answer was wrong or too late | "Sign-in didn't finish" |
| `/signin-unavailable` | Identity can't be reached | "Sign-in isn't available" |
| `/signout-callback` | waiting, then done | "Signing you out", "You're signed out" |
| `/no-kitchen` | no role, no restaurant, or a `403` | "No kitchen on this account" |
| any page of the kitchen | the session ended | "Your session has ended" |
| any page of the kitchen | the list is loading, failed, or has several kitchens | "Loading your kitchen", "We couldn't load your kitchen", "Which kitchen is this device for?" |

The first five are routes inside `AccessShellComponent`. The last two rows belong to `OwnerShellComponent`, because the
address must stay the one the person opened. "Sign in again" passes that address to Identity, so sign-in comes back to it.

"Page not found" is different: a kitchen is open, so it stays inside the shell with the rail or the tabs.

## 3. File-by-file breakdown

### `shared-ui`

- `lib/floor-tiles/floor-tiles.component.ts`: moved from the Customer app, because a second app needs it now. It knows no
  order, so it may live here. `--tal-tiles-dot` can give the dots their own colour. Without it, they follow the text colour,
  so the Customer app looks the same.
- `styles/primitives.css`: the tiles' position. A shared part can't use Tailwind classes of one app.

### `projects/owner`

- `layout/access-frame.component.ts`: tiles, logo, sheet. `withSignOut` puts the button at the end of the sheet.
- `ui/state-disc.component.ts`: the picture in a disc. `tone` says why: attention, done or quiet.
- `ui/busy-panel.component.ts`: one look for every wait.
- `ui/no-ring-note.component.ts`: the warning, so two states can't word it differently.
- `ui/state-panel.component.ts`: its sentence is now optional, because a wait has only a heading.
- `ui/icon.component.ts`: two icons more, and the `IconName` type for parts that pass a name on.
- `features/auth/*`, `features/not-found/*`, `layout/owner-shell.component.ts`: the words and pictures of the board.
- `styles.css`: the frame. Under 768px the sheet fills the rest of the screen; from 768px it stands in the middle.

- `core/auth/sign-in-starter.ts`: starts a sign-in from a button, and leads to `/signin-unavailable` when it can't start.
- `kitchen-access.spec.ts`, `app.routes.spec.ts`, `kitchen-skin.spec.ts`: the board's words, the ways out and the frame.

### Documents

- `docs/design/otlob-2026-12/`: the board and its source (`page.html?b=o11`). The report, `DESIGN.md` §8.2, the spec and
  `CLAUDE.md` name it. The report also lists the boards added since its review, and board 34 points to the new frame.

## 4. Tricky concepts and decisions

- **`role="status"` or `role="alert"`.** A wait is a status: it doesn't interrupt. A lost session is an alert, because it
  replaces the page under the person's hands.
- **A page must not read its state from somebody else's error.** "Sign-in didn't finish" used to look at
  `auth.error()`. The next attempt clears that error, so when Identity was down the page went back to "Signing you in" and
  stayed there with no button. Now the page remembers its own failure, and a sign-in that can't start always leads to
  `/signin-unavailable`. The Delivery app's page still has the old way.
- **The spinner is hidden from screen readers.** The heading says "Signing you in" already. With both, it would be heard
  twice.
- **No gradient around the logo.** `design-tokens.spec.ts` bans gradients. A shadow in the colour of the background hides the
  tiles behind the logo and does the same job.
- **`text-wrap: balance`** avoids a last line with one word. It changes nothing for a screen reader.
- **`zoom` on the spinner** makes the shared spinner larger without copying it or changing its rules.
- **`:has(tal-not-found-page)`** makes one page white on a tablet. The shell doesn't need to know which page is open.

## 5. Commit trail

1. `docs(design)`: the approved board. It comes first, because the code follows it.
2. `test(owner)`: the words, headings and warning of the board. Seven Owner tests fail, and the test of the shared tiles
   doesn't compile.
3. `refactor(shared-ui)`: the tiles move. The Customer app's tests don't change.
4. `feat(owner)`: the states and the frame. The tests pass.
5. `fix(owner)`: what the browser check found.
6. `test(owner)` and `fix(owner)`: the endless wait that the code review found. Four tests fail, then pass.
7. `docs(learning)`: this file.

## 6. Self-check questions

1. Why does "Your session has ended" live in the shell and not on a route of its own?
2. What would go wrong if the floor tiles were copied into the Owner app?
3. Which states warn about orders that don't ring, and why doesn't "Sign-in isn't available" do it?
4. Why is the wait a `status` and the lost session an `alert`?
