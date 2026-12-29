# Otlob design system: the rules for code

The UI of all four apps (Customer, Delivery Agent, Restaurant Owner, Admin) and the `Talabat.Identity` pages has one
source of truth, in two parts (constitution Principle VIII, [ADR-0003](../docs/adr/0003-adopt-otlob.md)):

| Question | Where to look |
|---|---|
| What does this screen look like? What does a state mean? | The [Otlob design report](../docs/design/otlob-design-report-2026-12.md) and its boards |
| Which exact colour, size, font, component or rule do I use in code? | This file |
| May I build this part now? | [`ROADMAP.md`, Design coverage](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md#design-coverage), and the API contract |

- **If the two disagree,** this file wins on values and accessibility, and the board wins on layout and content. Fix the
  other one in the same PR.
- **A board isn't a feature list.** Boards show the finished product, so some parts have no API yet. Leave those out.
  Never fake them with invented data.
- **Boards 60 to 68 show the first version,** which the Customer app, the Delivery app and the Identity pages follow. They
  show only what the APIs can send. The decisions behind them are in
  [`specs/008-otlob-first-version/design.md`](../specs/008-otlob-first-version/design.md).
- No other design document may be followed.

## 1. Character

Bold, warm and quick, like ordering in Cairo at night: white screens, **plum** text, one strong **hibiscus**, big round
headlines and real food photos. Three ideas carry it:

- **The order ring** (§5.1). One picture of an order that means the same thing in all four apps.
- **The paper ticket** (§5.3). The order travels between the four roles as one ticket.
- **A person first, then a system.** Sentences such as "Cairo Grill is cooking your food" come before codes and tables.

## 2. Colour

The palette lives in the Tailwind v4 `@theme` block and is **identical in every app**. A component never hard-codes a
value that has a token.

| Token | Value | Role |
|---|---|---|
| `canvas` | `#FFFFFF` | Page, cards, inputs, sheets |
| `soft` | `#F8F2F5` | Quiet areas: the page behind tickets, chips, a missing photo |
| `line` | `#EADFE6` | Dividers, and borders that only decorate |
| `edge` | `#9A8693` | Borders that carry meaning: inputs, empty checkboxes, an empty ring segment (3.4:1 on white) |
| `ink` | `#2A0F22` | Plum. Text, icons, outlines, and the main button in the three work apps |
| `ink-hover` | `#53294A` | Hover of `ink` buttons |
| `muted-ink` | `#6B5263` | Secondary text |
| `ended` | `#A794A0` | Filled segments of an ended or stuck order |
| `plate-off` | `#8E7687` | The empty plate of a closed kitchen |
| `switch-off` | `#CFC0CA` | The track of a switch that is off |
| `hibiscus` | `#B5123E` | The brand. The Customer's main button. Errors, late, stuck, destructive |
| `hibiscus-deep` | `#7E0A2B` | Hover of `hibiscus` buttons |
| `hibiscus-tint` | `#FFE4EA` | Background of an error or a late tag |
| `aubergine` | `#6A3F8F` | New and accepted |
| `aubergine-tint` | `#EEE7F5` | Its soft background |
| `saffron` | `#FFC233` | Open, cooking, selected in a work app's navigation |
| `saffron-deep` | `#8A5A00` | Saffron as **text** |
| `saffron-tint` | `#FFF1CC` | Its soft background |
| `saffron-chart` | `#D99200` | Charts only |
| `nile` | `#1B6FD0` | On the way, and delivery agents |
| `nile-deep` | `#0F4C96` | Nile as text on a tint or on `soft` |
| `nile-tint` | `#DFECFC` | Its soft background |
| `mint` | `#23813F` | Delivered, cash agreed, a switch that is on |
| `mint-deep` | `#1E6B38` | Mint as text on a tint or on `soft` |
| `mint-tint` | `#DDF3E1` | Its soft background |
| `night` | `#210A1B` | Dark headers and strips, by day too |
| `night-card` | `#371730` | A card on `night` |

**The action colour depends on the app.** Templates use the role (`bg-action`, `bg-action-hover`), never `bg-hibiscus`,
for a main button. Each app sets the role once on `:root`:

| Role | Customer and Identity | Delivery, Owner, Admin |
|---|---|---|
| `action` / `action-hover` | `hibiscus` / `hibiscus-deep` | `ink` / `ink-hover` |
| `destructive` (confirming a delete or cancel) | `ink` | `hibiscus` |
| `danger` (errors, late, stuck) | `hibiscus` | `hibiscus` |

So in a work app, hibiscus always means trouble. In the Customer app the main button is already hibiscus, so a
destructive one is plum.

### 2.1 Text contrast rule

Small text needs 4.5:1 (WCAG AA). Outlines and icons that carry meaning need 3:1.

| Text | On white | On `soft` | On its own tint |
|---|---|---|---|
| `ink` | 17.6 | 16.0 | 14.7 or more |
| `muted-ink` | 7.0 | 6.3 | 5.8 or more |
| `hibiscus` | 6.7 | 6.1 | 5.6 |
| `aubergine` | 7.7 | — | 6.4 |
| `saffron-deep` | 5.9 | 5.4 | 5.3 |
| `nile` | 5.0 | 4.49 **no** | 4.15 **no** |
| `nile-deep` | 8.4 | — | 7.0 |
| `mint` | 4.9 | 4.4 **no** | 4.2 **no** |
| `mint-deep` | 6.5 | — | 5.6 |
| `saffron` | 1.6 **never** | **never** | **never** |

- **On a tint or on `soft`, blue and green text uses the `-deep` shade.**
- **Text on a filled colour:** white on hibiscus (6.7), aubergine (7.7), nile (5.0), mint (4.9) and ink (17.6). On
  saffron, always `ink` (10.9).
- **Never colour alone.** Every state also has a word, an icon or a shape. Some people can't tell hibiscus from mint.
- `--tal-focus-ring` is a 2px white gap, then a 3px `ink` line. It stays visible on every colour, hibiscus included.

### 2.2 Night values (Phase 9b)

Night mode is plum, not black. The names stay and the values change. Don't ship it before Phase 9b.

| Token | Night | Token | Night |
|---|---|---|---|
| `canvas` | `#210A1B` | `hibiscus` as an outline or icon | `#F0567A` |
| cards | `#371730` | `hibiscus` as text | `#FFC0CF` |
| `soft` | `#2D1226` | `hibiscus-tint` | `#5A1531` |
| `line` | `#4B2843` | `aubergine` / `-tint` | `#E2B0EC` / `#46285C` |
| `edge` | `#8A6A80` | `saffron-deep` / `-tint` | `#FFD47A` / `#4C3413` |
| `ink` | `#FFF6FA` | `nile-deep` / `-tint` | `#A9CDFB` / `#1B345C` |
| `muted-ink` | `#CDB2C3` | `mint-deep` / `-tint` | `#A4E3B6` / `#1C4430` |

Filled buttons keep their day hibiscus and mint.

**The ring on a dark background,** at night, and by day on a `night` header or strip: aubergine `#E2B0EC`, saffron
`#FFC233`, nile `#5B9BE8`, mint `#4FBF73`, stuck `#F0567A`, ended `#8A6F80`, filled edge `#F3DCE8`, empty
edge `#8A6A80`.

## 3. Type

| Token | Font | Use |
|---|---|---|
| `font-display` | **Baloo Bhaijaan 2**, weight **800 only** | Headlines, names of kitchens on cards, and the one big still number (§3.1) |
| `font-sans` | **Readex Pro**, 400 to 700 | Everything else: text, buttons, prices, timers, tables |

| Step | Size and weight |
|---|---|
| Screen title | 34px on a phone, up to 42px on a wide screen |
| Greeting on a wide screen | 57px |
| Section or card title | 23 to 29px |
| Button, dish or person's name | 17px / 600 |
| Body | 15px / 400, line height 1.4 (16px in Delivery) |
| Secondary | 13px / 400 |
| Labels under tabs and under the stage line | 12px / 500. Nothing is smaller |

- Set sizes in `rem`, so browser zoom and text size settings work.
- Baloo sits high in its line. Use line height 1.04 with a shift down of `0.06em`, and line height 1.25 in Arabic.
- **Loading:** self-hosted `woff2` files from `@fontsource`, `font-display: swap`, **Latin subset** until Phase 9b adds
  Arabic. Never load from Google Fonts.
- **Fallbacks:** `'Segoe UI'`, Tahoma, `'Noto Sans Arabic'`, `'Geeza Pro'`, `system-ui`.
- `font-synthesis: none` stays, so a missing weight never turns into a fake bold.

### 3.1 Numbers

- **One large number per ticket or screen, one that never changes while you look at it, is in Baloo:** the order number,
  or the 485 at the door.
- **Every other number is in Readex Pro, weight 700:** prices, timers, quantities, tables.
- **Timers and columns need fixed-width digits, and the font has none.** `tabular-nums` does nothing in Readex Pro. Give
  each digit its own `0.67em` cell, centred, and put `dir="ltr"` on the whole number. Without it the cells swap places
  inside Arabic text.
- Split digits read badly aloud. Hide the cells from screen readers and give the number as one hidden text.
- Money is written "EGP 95". Decimals appear only when there are piastres: "EGP 95.50". The amount always comes from the
  API.
- Opening hours and past orders carry AM or PM: "Opens at 10:00 AM". The stage times of an active order don't: "8:14".

## 4. Space, radius, elevation

- **Spacing unit: 4px** (`--spacing: 0.25rem`). The boards use 4, 6, 8, 10, 12, 16 and 20px.
- Phone pages have 20px at each side.

| Token | Radius | Use |
|---|---|---|
| `rounded-tal-xs` | 9px | Tags |
| `rounded-tal-sm` | 13px | Chips, small buttons, quantity steppers |
| `rounded-tal-md` | 16px | Buttons and inputs |
| `rounded-tal-lg` | 20px | Cards, tickets, photos on cards, strips |
| `rounded-tal-xl` | 28px | Dialogs, and the top corners of a sheet |

| Token | Shadow | Use |
|---|---|---|
| `shadow-tal-sm` | `0 1px 0 #EADFE6, 0 6px 18px -10px rgb(42 15 34 / 25%)` | Cards |
| `shadow-tal-md` | `0 8px 14px rgb(42 15 34 / 13%)` | Tickets. Use a `drop-shadow` filter, so the notches cast no shadow |
| `shadow-tal-lg` | `0 20px 50px -20px rgb(42 15 34 / 40%)` | Dialogs and floating strips |

## 5. Components

Shared parts live in `projects/shared-ui`. They know shapes and numbers, never orders or restaurants; each app turns a
backend status into their inputs. See board [53](../docs/design/otlob-2026-12/53-parts.webp).

### 5.1 The order ring

A round tray cut into four slanted segments. Board
[51](../docs/design/otlob-2026-12/51-order-ring-language.webp) shows every state.

| Segments | State | Colour | Centre | Customer status | Owner status |
|---|---|---|---|---|---|
| 0 | Sent | — | Three dots | `Placed` | `AwaitingRestaurant` |
| 1 | Accepted | `aubergine` | Tick | `Accepted` | `Accepted` |
| 2 | Cooking | `saffron` | Open, with a flame | `Preparing` | `Preparing` |
| 2 | Ready | `saffron` | **Solid `ink`**, with a bag | `ReadyForPickup` | `ReadyForPickup` |
| 3 | On the way | `nile` | Scooter | `OnTheWay` | — |
| 4 | At your door | `mint` | House | `Delivered` | — |
| Kept | Ended early | `ended` | Cross | `Rejected`, `Cancelled`, `DeliveryFailed` | `Rejected`, `Cancelled` |
| Kept | A problem with this order: late (Owner), stuck (Admin, Phase 9) | `ended`, and the next segment in `hibiscus`, slipped outwards | "!" | — | `AwaitingRestaurant` past its *Acceptance Deadline* |

Rules:

1. **All filled segments take the colour of the current stage.**
2. **It always fills clockwise, in Arabic too.** Never mirror it. Straight bars do follow the reading direction.
3. **A filled segment has a heavy `ink` edge; an empty one is hollow with a thin `edge` line.** The ring must also read
   without colour.
4. **Only the server moves it.** A tap never fills a segment before the API confirms.
5. **An ended order keeps the segments it reached.** Where the API doesn't say how far it got, as in a list, the ring is
   empty with a cross.
6. **A red segment means "there is a problem with this order"** in every work app, and nothing else. Words beside it say
   which one: "Late by 3 minutes".
7. **A word always stands beside it.** Beside a visible word the ring is `aria-hidden`; alone, it is an image whose name
   is the state.

Drawing, on a 120 × 120 view box, starting at the top:

| | 34px and larger | Under 34px |
|---|---|---|
| Outer / inner radius | 53 / 31 | 53 / 27 |
| Filled edge / empty line | 6 / 2.6 | 8 / 5 |
| Centre icon | From 56px. The bag for Ready from 34px | Only "!" (from 26px) and the cross (from 30px). Ready keeps its solid centre |

Each cut leans 24° backwards from the outside to the inside. The reference drawing is `ring()` in
[`lib.js`](../docs/design/otlob-2026-12/source/lib.js). It is a mock-up to copy the shape from, not code to import.

The **stage line** is the same thing as four straight bars with a label and a time under each. A time appears only when
the API sends it.

### 5.2 The kitchen plate

A kitchen is a **whole** plate, never a cut ring, so it can't be read as an order.

- **Open:** `ink` rim with a `saffron` dish, and "Open till 1:00 AM".
- **Closed or paused:** an empty `plate-off` ring with a short bar, and "Opens at 12:00 PM".
- **A paused kitchen** says "Closed for now" to customers, with no time. Only the Owner app says "Paused".
- The words are required. If the API sends no hours, write only "Open" or "Closed".

### 5.3 Parts

| Part | Rules |
|---|---|
| **Button** | Radius 16, 17px / 600. Customer: 54px for the main button (`size="lg"`), 42px for small ones. Work apps: 56px, and 64px for the step that moves the order on. `primary` = `action` with white text, one per view. `secondary` = 1.5px `ink` outline. `ghost` = text only. `destructive`: see §2 |
| **Disabled or waiting button** | `soft` background, `muted-ink` text and a `line` border, with words that say why ("Wait for the bag"). Don't fade a button with opacity |
| **Slide** | 72px, for a step that can't be undone at the door. Dragging is never the only way: Enter works, and a tap asks once to confirm |
| **Text link that acts** | Weight 600. `hibiscus` in Customer; `ink` and underlined in work apps |
| **Input** | 54px (56px in work apps), 1.5px `edge` border, label above. Focus: 2.5px `action` border. Error: 2.5px `hibiscus` border on `hibiscus-tint`, a warning icon, and the message below, linked with `aria-describedby` |
| **Chip** (a filter) | 42px or taller to press, `soft`. Chosen: `ink` with white text, and `aria-pressed` |
| **Tag** (a state) | 27px, 13px / 600, a tint with its text shade: new = aubergine, cooking = saffron, on the way = nile, done = mint, late or error = hibiscus, neutral = `soft` |
| **Switch** | 52 × 31px inside a full-size target. On: `mint`. Off: `switch-off` with a 1.5px `edge` border. The word On or Off stays beside it |
| **Stepper** | Minus, number, plus. At 1, a bin replaces the minus. Each button is a full touch target |
| **Dish that ran out** | Grey photo, `muted-ink` text and the words "Ran out". It stays on the menu, without a button |
| **Card** | White, radius 20, `shadow-tal-sm` |
| **Ticket** | A card with a dotted tear line and two round notches in the colour of the page behind it. Above the line: the food. Below: people, place, money |
| **Sheet and dialog** | Angular CDK through `DialogService`. Sheet on a phone, dialog on a wide screen, `night` backdrop at 45% |
| **Strip** | `night`, white text, radius 20. The live order above the phone tabs, or an undo. It never covers a control |
| **Loading, empty, error** | Every server-driven view has all of them. Empty and error use a drawing or a plate, one sentence and one action. After a lost connection the last data stays, greyed, with its time |
| **Missing photo** | A `soft` block with no icon. The Owner app also writes "No photo yet" |

### 5.4 Customer layout

Boards [60](../docs/design/otlob-2026-12/60-first-market-and-kitchen.webp) to
[65](../docs/design/otlob-2026-12/65-first-wide-screen.webp).

- **Phone, under 768px:** the address and the tray button on top, content, then three tabs: Market, Orders, You. Search
  waits for Phase 16 and Lamma for Phase 19.
- **A guest** sees the logo and "Sign in" on top instead of the address and the tray.
- **An active order** rides above the tabs as a strip. With several, it shows the newest and "+1 more".
- **Wide, 768px and up:** one header row with the logo, address and links.
- **From 1280px the tray is a column:** always on a kitchen page, and in the market only when it holds a dish.
- **The way to the tray:** a button at the top with the number of dishes on it. A kitchen page also has a full-width
  `action` bar at the bottom, with the number of dishes and
  the total from the API. Fixed bars reserve their own height, so they never cover the last item or another button.
- Cart and checkout are one page, "Your tray".

## 6. RTL-ready rules

- Logical properties only: `ps-*`, `pe-*`, `ms-*`, `me-*`, `start-*`, `end-*`, `inset-inline-*`. Never `pl-*`, `pr-*`,
  `ml-*`, `mr-*`, `left`, `right`, or `env(safe-area-inset-left|right)`. Align text with `start` and `end`.
- Arrows and chevrons flip with `:dir(rtl)`. **The ring, the clock, photos and digits never flip.**
- Every screen a phase touches gets an RTL screenshot at its gate.

## 7. Do / don't

**Do**

- Put one main button in each view.
- Lead with the answer to the person's question, then the details.
- Keep touch targets at 42px or more (Customer, Admin) and 56px or more (Delivery, Owner), and the focus ring visible.
- Check at 320, 768 and 1280px and at 200% zoom.
- Respect `prefers-reduced-motion`.

**Don't**

- Don't use hibiscus in a work app for anything but late, stuck, errors or destructive actions.
- Don't show a price, time, distance or promise the API didn't send.
- Don't use a gradient, except for the drawn sky and a `night` fade under text on a photo or map.
- Don't use Fraunces, Poppins, DM Sans, Roboto Mono, Google Fonts, or Tailwind's default colours.
- Don't cover work in progress with a dialog nobody asked for. A new order joins the end of the list, and a bar says so.
- Don't copy the screenshots in `docs/screenshots` or `docs/ui-images`. They show older designs.

## 8. Skins

The palette, fonts, ring and parts are the same everywhere. A skin changes only what is listed here.

### 8.1 Delivery

For a phone in one hand, in sun or a dark stairwell. Boards [66](../docs/design/otlob-2026-12/66-first-agent-work.webp)
and [67](../docs/design/otlob-2026-12/67-first-agent-hard-moments.webp) are the first version. Boards 20 and 21 come
later.

- **One question per screen,** answered in the largest type on it.
- **Touch:** `--tal-touch-target` is 56px (`3.5rem`), and `--tal-touch-target-lg` is 64px (`4rem`) for the one step that
  moves the delivery on. Body text is 16px.
- **Layout:** made for 320 to 430px. A wider screen shows the same column, `max-inline-size: 30rem`, centred.
- **Header:** `night`, with the ring in its night colours, the place and the order number. It can't be mistaken for the
  Customer app.
- **Slides, not buttons,** for the two steps that can't be undone: "I have the bag" and "Cash in, food out".
- **The queue never moves by itself.** New orders wait behind a button, and a taken one turns grey in place.
- **Tabs:** Work, Delivery and History, 56px or taller. The current one has a `saffron` pill behind its icon,
  bold text and `aria-current="page"`.
- **Safe areas:** the header pads `env(safe-area-inset-top)` and the tabs pad `env(safe-area-inset-bottom)`.

### 8.2 Restaurant Owner (Phase 7)

For a tablet two steps away from hot oil. Boards 30 to 34, [38](../docs/design/otlob-2026-12/38-owner-phone-and-upright-tablet.webp)
and [39](../docs/design/otlob-2026-12/39-owner-dishes-past-orders-and-windows.webp) are day one, with [45](../docs/design/otlob-2026-12/45-owner-at-the-door.webp); 35 to 37 come later. The
behaviour is in [`specs/009-restaurant-owner-app/design.md`](../specs/009-restaurant-owner-app/design.md).

- A `night` side rail, with a `saffron` block behind the current page.
- Three columns: New on `aubergine-tint`, In the kitchen on `saffron-tint`, On the counter on `nile-tint`.
- **By width:** from 1024px the rail and three columns; from 768px the rail and one column with a switcher, tickets two by
  two; under 768px one column with tabs at the bottom.
- The order bar is `aubergine`, and `hibiscus` for the last three minutes and when late.
- **"Show" points at the order** (board [46](../docs/design/otlob-2026-12/46-owner-show-points-at-the-order.webp)): a 5px
  line, 4px away from the ticket, for two seconds, then it fades. It has the colour of the order bar. It covers no button
  and moves nothing, and a second tap starts it again. Not built yet.
- **Strips** sit under the order bar, one at a time: a lost connection (`saffron`), then paused (`night`), then sound off
  (`saffron`).
- The account button is an icon. Identity sends no name to take a letter from.
- **Before a kitchen is open** (board 45): the logo on `night` floor tiles, then a white sheet, `30rem` wide at
  most. From 768px the sheet stands in the middle. The main button is 64px.
- **The picture of such a message** is an icon in an `88px` disc: `saffron` when something needs a person, `mint-tint` when
  it is done, `aubergine-tint` for page not found. A wait has the 72px spinner, and "No kitchen on this account" keeps the
  bare icon of board 34.
- Touch targets are 56px or more.

### 8.3 Admin (Phase 9)

For a desktop. Boards 40 to 44. Quiet by default: only orders that need a person use colour. Every chart has a headline
that states the finding, direct labels, and `saffron-chart` in place of `saffron`.

### 8.4 Identity pages

Sign-in, register, logout and error pages live in the backend repository (`Talabat.Identity`) and use the Customer skin.
No build step shares the tokens, so copy the values from §2 and update them together. Board
[68](../docs/design/otlob-2026-12/68-first-sign-in.webp): the logo on hibiscus floor tiles, then a white sheet. On a wide
screen the sheet is `30rem` at most, in the middle.

## 9. Motion

Motion only says that something real changed. Board [56](../docs/design/otlob-2026-12/56-motion.webp).

| What | How |
|---|---|
| A segment fills | 240ms, along its slant, after the server confirms |
| Cooking | A slow pulse, 2.4s. Ready doesn't move |
| The scooter takes the third segment | 600ms along the rim |
| Delivered, the ring closes | 700ms, once |
| The ticket tears off | 320ms, then "Order this again" |
| "Show" points at an order (Owner) | The line is there at once, stays 2s, then fades in 400ms |

With reduced motion, segments just change colour, and the line goes away without a fade.

## 10. Pictures and words

- **Photos** come from the API. Real food, warm, close. Don't stretch them, and don't put text on one without a `night`
  fade.
- **Drawings** (food, skyline, floor tiles, scooter) are inline SVG, use only palette colours, and are hidden from
  screen readers. One exception: the skin of the scooter's rider (`#b9775a`, shaded `#a8674b`), as boards 62 and 65
  draw it. The sky and greeting that follow the hour come in Phase 9b.
- **Names:** people see "Otlob". Code, packages, namespaces, repositories and Identity client ids stay "Talabat".

The screens use everyday words. Code, APIs and docs keep the glossary terms (backend `CONTEXT.md`):

| Glossary | On screen |
|---|---|
| Cart | Tray |
| Restaurant | Kitchen, or its name. The list of them is the Market |
| Queue, Claim | Work, "Take it" |
| Release | "Give this order back" |
| Delivery Agent | Their first name, or "your agent" |
| Reason Code | A sentence, never the code |

- Say what happened, then what to do. "Cairo Grill can't cook this tonight. You haven't paid anything."
- Buttons name the result: "Send to the kitchen", "Food is ready". Not "Submit".
- Never show a status code, an enum name or a raw backend message.
- Arabic is Egyptian and needs a native writer before it ships.

## 11. Changing the design

Change the value here, in the report if it appears there, and in `styles.css`, all in one reviewed PR. A colour or a
size needs no constitution amendment. Reversing a decision in ADR-0003 needs a new ADR.
All apps change their tokens together: `design-tokens.spec.ts` in `delivery` and `owner` compares them with the Customer's.

**Added in this file.** The boards don't show these, or draw them weaker, so change them freely if a better answer
appears: the focus ring, `ink-hover` as a button hover, the `edge` border on inputs and on a switch that is off, 42px
filter chips (drawn at 36), the shape of a disabled button, the tap-and-confirm on a slide, and the hidden text for
split digits.
