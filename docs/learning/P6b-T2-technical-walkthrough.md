# P6b-T2 technical walkthrough: the Otlob foundation

Ticket: [frontend #67](https://github.com/engakhattab/talabat-frontend/issues/67) · Spec:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) (tests 17 to 20) · Design:
[`talabat-web/DESIGN.md`](../../talabat-web/DESIGN.md) · Decision: [ADR-0003](../adr/0003-adopt-otlob.md)

## 1. Domain and business intent

Users now see **Otlob** in its new colours, fonts and shapes. The pages keep their old content and order. T3 to T7
redesign them one by one, with the parts this ticket builds.

| What | Where it comes from |
|---|---|
| The Customer has Market, Orders and You | D6 |
| The Agent has Work, Delivery and History | D19 |
| One ring shows how far an order is, in both apps | `DESIGN.md` §5.1 |
| Hibiscus is the Customer's action colour, plum is the Agent's | `DESIGN.md` §2 and §8.1 |
| An order cancelled by an Admin says "Otlob" cancelled it | The visible name; the code value is still `Admin` |

**The backend decides, the UI only reflects** (constitution, Principle I). The ring makes no decision: a page gives it a
number from 0 to 4. The page gets that number from the *Customer Order Status* the API sent. Only the visible name
changed: packages, client ids and `Talabat.Identity` keep "Talabat".

## 2. Flow through the app

No route, guard, store, request or response changed. What changed is what stands around the page:

1. The browser opens `/orders` → `CustomerShellComponent` draws the header, the page and, below 768px, the tabs.
2. A tap on a tab is a `routerLink` to a route that already existed. `authGuard` and then `profileGuard` still decide. A
   guest who taps Orders is sent to sign in.
3. The page → store → generated `api-*` service → interceptors → backend path is the same, and so are the typed errors
   and the loading, error, empty and data states.
4. `routerLinkActive` marks the current tab with bold text and `aria-current="page"`.

A colour travels through three levels:

```text
--color-hibiscus: #b5123e              the palette, in each app's @theme
--tal-color-action: var(--color-…)     the job, set by each app (:root)
.tal-button { background: var(--tal-color-action) }   shared-ui, which knows only the job
```

So the same button is hibiscus in one app and plum in the other, and `shared-ui` never knows which app it is in.

## 3. File-by-file breakdown

All paths are under `talabat-web/`.

### `projects/shared-ui`: the parts

They live here because both apps draw them. They know segments, colours and words. They import nothing from an app or
from `api-*`.

| File in `src/lib/` | What it does | Who uses it next |
|---|---|---|
| `order-ring/` | Four segments, filled clockwise. `filled` 0 to 4, `state` `active`, `ready` or `ended`, `size`, `onPlate`, `label` | T5: order page, order list and strip. T7: history |
| `stage-line/` | The four stages as bars with a word and a time. `stages`, `filled`, `ended` | T5: under the ring |
| `plate/` | Open or closed, as a shape and a word. `open`, `label`, `labelHidden` | T3: restaurant card and menu |
| `slide/` | The step nobody can undo. `label`, `tone`, `disabled`, `busy`, output `confirmed` | T7: "Picked up" and "Delivered" |
| `ticket/` | Paper with a tear line. Dishes on top, `[ticket-stub]` below. `behind`, `torn` | T4: cart and checkout. T5: receipt. T7: a job |
| `strip/` | A dark band for one running order. `heading`, `detail`, `[strip-start]`, `[strip-end]` | T5: above the tabs |
| `logo/` | The word Otlob with the ring as its O. Size and colour come from the text around it | Both shells now |

- **T3:** `<tal-plate [open]="restaurant.isActive" label="Open now" />`. Take the words from `openState`.
- **T4:** put the dishes in the ticket's body and the total from the API in the stub.
- **T5:** map the status to `filled` in one place in the orders feature, never in `shared-ui`. Put the strip in the
  sticky area of `customer-shell.component.ts`, above `<tal-tab-bar />`.
- **T6:** move the customer's name and "Sign out" from `header.component.ts` to the You page.
- **T7:** set `busy` on the slide while the server answers. Use `disabled` with a label that says why, such as "Wait for
  the bag".

Also changed: `styles/primitives.css` (all shared styles), `public-api.ts`, and the existing input (a warning icon),
empty state (a drawing, which a page can replace), error state (a triangle) and chip (a `new` tone). Each new part has a
`.spec.ts` next to it, and `primitives-stylesheet.spec.ts` lists their classes.

### `projects/customer`

| File | Why |
|---|---|
| `src/styles.css` | The palette, the jobs of each colour and the font faces. It belongs to the app, because each app picks its own values |
| `src/app/layout/header.component.ts` | Logo and links. The hamburger menu is gone, because the tabs replaced it |
| `src/app/layout/tab-bar.component.ts` | The phone tabs |
| `src/app/layout/main-links.ts` | One list for the header and the tabs, so they can't differ |
| `src/app/layout/wide-layout.ts` | One 768px rule for the header and the shell |
| `src/app/layout/customer-shell.component.ts` | Holds the sticky bottom area |
| `src/index.html`, `public/favicon.svg` | Name, icon and `viewport-fit=cover`, which makes the safe-area padding work |
| `features/**`, `ui/address-form-modal.component.ts`, `app.html` | Only colour names changed, such as `bg-cream` to `bg-canvas` |
| `features/orders/pages/order-details.page.ts` | Also says "Otlob" for an Admin cancellation |

### `projects/delivery`

`src/styles.css` has the plum action colour, the dark header and the saffron pill. `layout/delivery-shell`,
`layout/access-shell` and `layout/bottom-nav` have the new header and tabs. `app.routes.ts` has the new page titles.
Page headings such as "Queue" stay until T7.

### Tests, packages and E2E

- `package.json`: adds `@fontsource/baloo-bhaijaan-2` 5.3.1 and removes Fraunces. Both fonts are served by us.
- Both `design-tokens.spec.ts` files read the palette out of `DESIGN.md` and compare. A changed colour in only one place
  fails.
- The use of the shared sheet is checked in `shared-primitives.spec.ts` (Customer) and `operations-skin.spec.ts` (Delivery).
- `DESIGN.md` §2.2 now also names the grey of an ended ring on a dark strip. The code needed it and it wasn't written down.
- Both `product-name.spec.ts` files are new: no visible "Talabat" may come back.
- `e2e/customer-order.spec.ts` and `e2e-delivery/support/agent-session.ts` follow the new labels.

## 4. Tricky concepts and decisions

**The ring in Arabic.** A page in Arabic is mirrored, but a clock isn't. SVG coordinates don't follow `dir`, so the ring
stays clockwise as long as nothing flips it. A test checks this.

**A segment slides in along its own cut.** CSS `translate` and the SVG `transform` attribute fight over one element. So a
`<g>` turns the segment and the `<path>` inside it moves. All four then share one animation.

**Movement only on change.** The ring remembers its last value with `linkedSignal`, which can see the previous value. On
the first render nothing is new, so an order opened late stands still. With reduced motion there is no movement at all.

**The slide has three ways in.** Drag to the end, press Enter, or tap and confirm. The browser sends a `click` after a
drag and after Enter as well. Without care, one gesture would confirm and then ask again. `onDragMove` marks that click to
be ignored, and `onKeydown` calls `preventDefault()`. The second click of a double tap doesn't count as an answer.

A touch screen often sends **no** click after a drag. The first version kept waiting for it and ate the next real tap, so
the mark now expires after 100 ms. iOS Safari doesn't focus a tapped button either, so `blur` never comes. A press
anywhere else also takes the question back.

**A rule outside a layer always wins.** Both apps had `button, input { font: inherit }` outside every `@layer`. It beat
the whole shared sheet, whatever the selectors: buttons stayed at 15px / 400, not 17px / 600, and iOS zoomed into fields
under 16px. Tailwind already does this reset in its `base` layer, so the rule is gone and a test keeps it out.

**A sticky bar inside its own element.** The Delivery bar was `position: sticky` inside `<tal-bottom-nav>`, which is
exactly as tall as the bar. A sticky box can't leave its parent, so on a long page it scrolled away. `display: contents`
removes the parent's box. Unit tests can't see this, because jsdom has no layout. The browser check found it.

**`:dir(rtl)` matches children too.** The slide's arrow was flipped twice, once as `<svg>` and once as `<path>`, and
vanished. The selector is now `.tal-slide__thumb > svg:dir(rtl)`.

**Room for the focus ring.** The ring is 5px wide. A tab at the edge of the screen needs a margin, or its ring is cut off.

**Tailwind's spacing unit is 4px now**, not 6px. Old pages look tighter until T3 to T7 rebuild them.

**Not done, on purpose:** no "stuck" ring (Phase 9), no switch or stepper part (this ticket doesn't name them), no greyed
out features, and no redesign of a page. The floating cart button stays until T3.

## 5. Commit trail

| Commit | Proves |
|---|---|
| `6b221f9` test (red) | The new parts were specified first. `shared-ui` didn't compile: 7 missing modules |
| `08ccef3` test (red) | Direction A tests move to Otlob under working rule 3 and ADR-0003. Customer 13 failed, Delivery 9 failed |
| `4bcb839` feat | The shared parts: `shared-ui` 42 of 42 pass |
| `bdf94c8` feat | Colours, fonts and shapes in both apps |
| `f9de7e2`, `45a2a49` feat | The two shells |
| `d1dd8b9` feat | The visible name and the icons: Customer 352 and Delivery 194 pass |
| `7ecc3a4` test | The live suites follow the labels. The live Customer suite passes |
| `e5b5511` fix | What only a real browser showed |
| `5a89665` test (red) | What the code review found: `shared-ui` 4, Customer 1 and Delivery 1 failed |
| `77f32c6` fix | The fixes: `shared-ui` 46, Customer 353 and Delivery 195 pass |

## 6. Self-check questions

1. Why does `shared-ui` read `--tal-color-action` and not `--color-hibiscus`?
2. The API sends `Preparing`. Which file should turn it into a number for the ring, and why not the ring itself?
3. What would happen after a full drag if `ignoreNextClick` didn't exist?
4. Why did the Delivery tabs scroll away although they had `position: sticky`, and why did no unit test notice?
5. A selector in `@layer components` loses against `button { … }` outside a layer. Why?
6. Which spec fails if somebody changes a colour in `styles.css` but not in `DESIGN.md`?
