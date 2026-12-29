# Otlob: the full UI/UX design (December 2026)

![Otlob cover: the customer, agent, kitchen and control room apps](otlob-2026-12/00-cover.webp)

**Just order. We've got the rest.**
**اطلب، والباقي علينا.**

This is the complete visual design for all four apps: customer, delivery agent, restaurant owner and admin.

**Status: approved by the project owner on 23 December 2026 as the visual source of truth**
([ADR-0003](../adr/0003-adopt-otlob.md)). It works together with two other files:

| File | What it decides |
|---|---|
| This report and its boards | What a screen looks like, and what a state means |
| [`talabat-web/DESIGN.md`](../../talabat-web/DESIGN.md) | The exact values and rules for code |
| [`ROADMAP.md`, Design coverage](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md#design-coverage) | When each board is built |

**A board isn't a feature list.** The design was made with a free hand, so some parts need features the backend doesn't
have. Build only what the roadmap gives to the current phase, and leave out what the API can't send.

**Building Phase 6b? Use boards 60 to 68.** They show only what the APIs can send in the first version. The reasons are in
its [design document](../../specs/008-otlob-first-version/design.md). The other Customer and Delivery boards show the
finished product. Restaurant owner boards 30 to 34, 38, 39 and 45 do the same job for Phase 7,
with their reasons in [its design document](../../specs/009-restaurant-owner-app/design.md).

- The identity works all year. Nothing in it depends on a season.
- "Otlob" (أطلب) was a real Egyptian food-ordering brand. Read [What you should know](#what-you-should-know) before any
  public launch.
- Every person, place, price and number in the pictures is invented.
- **Updated on 23 December 2026 after a senior design review.** It changed the ring, the colours, the fonts for numbers
  and most of the restaurant owner app. Customer, agent and admin screens took the new ring, colours and fonts; their
  flows are the same.
- **Three boards added on 28 December 2026,** all for the restaurant owner app on day one: 38 (the phone and an upright
  tablet), 39 (new dishes, past orders and small windows) and 45 (before a kitchen is open, and page not found).

**Contents:** [The idea](#the-idea) · [Customer](#customer) · [Delivery agent](#delivery-agent) ·
[Signing in](#signing-in) · [Restaurant owner](#restaurant-owner) · [Admin](#admin) · [Design system](#design-system) ·
[What it needs from the backend](#what-it-needs-from-the-backend) · [Build order](#build-order) ·
[Known UX edge cases](#known-ux-edge-cases-deferred-to-later-phases) · [What you should know](#what-you-should-know)

---

## The idea

Today each app describes an order in its own words. Here all four share one picture: **the order ring**.

It is a round tray seen from above, cut into four segments. A segment fills when that stage really happens. The same
ring is the O in Otlob, the dot under the last letter of أطلب, and the checklist for a new restaurant.

![Six order states, plus stuck, ended early, Arabic, open, closed, new restaurant, and the night
versions](otlob-2026-12/51-order-ring-language.webp)

| Segments filled | State | Colour | Centre | Backend status today |
|---|---|---|---|---|
| 0 | Sent | None, all four are hollow | Three dots | `Placed` (owner side: `AwaitingRestaurant`) |
| 1 | Accepted | Aubergine | Tick | `Accepted` |
| 2 | Cooking | Saffron | **Open**, with a flame | `Preparing` |
| 2 | Ready, on the counter | Saffron | **Solid dark**, with a bag | `ReadyForPickup` |
| 3 | On the way | Nile blue | Scooter | `OnTheWay` |
| 4 | At your door | Mint green | House | `Delivered` |

- **A filled segment has a heavy edge. An empty one is hollow with a thin edge.** The ring reads without its colour.
- **Cooking and Ready differ in the centre.** At small sizes the icons disappear, but the solid centre stays.
- **Only work in progress moves.** Cooking pulses slowly; Ready is still.
- All filled segments take the colour of the current stage.

| Other states | How it looks |
|---|---|
| Kitchen open | A whole plate with a saffron dish, and "Open till 1:00" |
| Kitchen closed or paused | An empty grey plate, and "Opens at 12:00" |
| A problem with the order: late for the owner, stuck for the admin | The other segments turn grey and the blocked one slips out in hibiscus, with "!" and the waiting time |
| Rejected, cancelled or failed | A grey ring with a cross, and the reason |
| New restaurant | Plum segments for owner, hours, menu and photos, in any order, with "2/4" |

- A kitchen is always a whole plate and an order is always a cut ring, so the two can't be confused.
- **The ring always fills clockwise, in Arabic too,** like a clock. The page and straight progress bars do start from
  the right. [Material Design](https://m2.material.io/design/usability/bidirectionality.html) says the same about
  circular progress. Apple's right-to-left guidance asks for progress controls to flip and makes no exception for
  circles, so this is a choice to test with Arabic readers.

At any moment, everyone sees the same ring and gets the answer to their own question:

![One order at 8:32 PM on the customer, kitchen, control room and agent
screens](otlob-2026-12/01-one-order-four-hands.webp)

---

## Customer

### Phase 6b: the first version

Everything here works with today's Customer API plus one small backend ticket (B1).

#### The market and a kitchen

![A guest, a signed-in customer, an open kitchen, back from sign-in, and a closed
kitchen](otlob-2026-12/60-first-market-and-kitchen.webp)

- There is no welcome screen. A guest sees food first, with the promise and the sign-in button above it.
- Open kitchens come first. A closed one can still be read.
- A guest's dish is on the tray when they come back from sign-in.

#### The tray

![Ready to send, first address, another address, a dish that ran out, a closed kitchen, and two
kitchens](otlob-2026-12/61-first-tray.webp)

- Cart and checkout are one page. It reads the menu when it opens, so a problem shows before sending.
- The first address is asked for here. Changing the address affects this order only.

#### Following an order

![Sent, cancelling, accepted, cooking, ready and on the way](otlob-2026-12/62-first-following-an-order.webp)

- Cancelling works only while the order is Sent.
- Each stage shows the time it really happened. There is no arrival time, so the screen promises none.

#### After dinner

![Delivered, receipt, order again, orders, two orders at once, and
You](otlob-2026-12/63-first-after-dinner.webp)

- "Order again" fills the tray from today's menu and says what is missing. It never sends by itself.
- The green screen stays for two hours, then the order becomes a receipt.

#### When it goes wrong

![Four endings, loading, errors and empty states](otlob-2026-12/64-first-problems-and-states.webp)

- "You haven't paid anything" appears only where it is certain. A failed delivery shows only the reason.

#### On a wide screen

![Market, kitchen and tracking on a wide screen](otlob-2026-12/65-first-wide-screen.webp)

- From 1280px the tray is a column: always in a kitchen, and in the market only when it holds something.

### Later: the finished product

These boards need features the backend doesn't have yet. `ROADMAP.md` says which phase brings each one.

#### Arriving

![Welcome, address and sign-in](otlob-2026-12/10-customer-arriving.webp)

- The address asks for a **landmark** and a **voice note**, because that is how people in Cairo explain a door.
- Sign-in keeps the chosen dish on screen, so the question has a visible reason.

#### Choosing

![Market, search, kitchen and dish](otlob-2026-12/11-customer-choosing.webp)

- Search answers a craving and a budget ("something hot under 100") with dishes, not shops.
- A closed kitchen always shows the time it opens again.

#### Ordering and waiting

![Tray, Lamma, cooking and on the way](otlob-2026-12/12-customer-ordering-and-waiting.webp)

- Cart and checkout become one page.
- **"Which note will you use?"** The agent then arrives with the exact change.
- **Lamma** (لمّة) is one tray for several people. The app works out who owes what.
- The board says you can cancel until the food leaves the kitchen. Nobody has decided who pays for that food, so today's
  rule stays: only while the order is Sent.

![One dinner in five pictures](otlob-2026-12/18-customer-one-dinner-five-pictures.webp)

#### After dinner, with another kitchen on offer

![Delivered, orders, kitchen said no, and account](otlob-2026-12/13-customer-after-dinner.webp)

- When a kitchen says no, the screen says nothing was paid and offers the same dinner from another kitchen.

#### Morning, rush hour, evening and night

![Morning, rush hour, evening, night mode and cooking at night](otlob-2026-12/14-customer-moods-and-night.webp)

- The layout stays the same. The sky and the first question change with the hour.
- In the rush, the app leads with kitchens that are still quick and gives a small discount for waiting.
- Night mode is plum instead of black, so photos stay warm.

> **Seasonal mode (optional).** The same layout can take a short seasonal header, for example a countdown to Maghrib
> and arrival times before it during Ramadan. It would be switched on for those weeks only. It isn't part of the brand,
> and no board shows it.

#### Arabic

![Four customer screens in Arabic](otlob-2026-12/15-customer-arabic.webp)

- The layout and the straight bars mirror. The ring still fills clockwise.

#### Desktop

![Market and tray on a wide screen](otlob-2026-12/16-customer-desktop-market.webp)
![Tracking on a wide screen](otlob-2026-12/17-customer-desktop-tracking.webp)

---

## Delivery agent

Every screen answers one question, in type you can read at arm's length.

### Phase 6b: the first version of the agent app

Everything here works with today's Delivery API plus one small backend ticket (B2).

![Six questions: where is the work, where do I collect it, is it ready, is this my bag, where does it go, what do I
take](otlob-2026-12/66-first-agent-work.webp)

- Ready food comes first. The list never moves by itself, so a thumb never lands on the wrong order.
- The two steps that can't be undone are slides: "I have the bag" and "Cash in, food out".
- The customer's name, address and phone appear only after taking the order.

![Failed delivery, half a pickup, a cancelled order, history, and ten smaller
states](otlob-2026-12/67-first-agent-hard-moments.webp)

- Waiting for the kitchen isn't an error. The button says "Wait for the bag" and changes by itself.
- A person who isn't an agent is told how to apply.

### Later: the finished agent app

![Finding work, navigating, collecting the bag and taking the cash](otlob-2026-12/20-agent-evening.webp)

- Pay, distance and cash are visible **before** taking a job.
- At the counter the whole screen is the order number. The same number is on the bag.
- At the door: the amount, the note the customer chose, and the change to give back.

![Finding the door, nobody answers, end of shift, and the door in Arabic](otlob-2026-12/21-agent-hard-moments.webp)

- When nobody answers, the app guides the agent through the steps and says when they may leave.
- At the end of a shift, cash is split into three piles: hand in, change float, tips.

---

## Signing in

These pages belong to `Talabat.Identity`, so all four apps share them. Ticket B3 gives them this look and changes no
behaviour.

![Sign in, a mistake, a new customer, a new agent, signing out, an error, and a wide
screen](otlob-2026-12/68-first-sign-in.webp)

- They belong to another site, so they can't show the dish a guest chose. The app remembers it instead.
- An error is one sentence next to its field, with no field names from the code.

---

## Restaurant owner

The Owner app is built in Phase 7, so this section says what it can do on its first day and what has to wait. In this
app the main button is **plum**. Hibiscus appears only when something is late, stuck or destructive.

### Phase 7 Day-1 Scope

Everything here works with today's Owner API.

#### The kitchen counter

![Kitchen board with three columns: new, in the kitchen, on the counter](otlob-2026-12/30-owner-kitchen-counter.webp)

| Column | `fulfillmentStatus` | Ring | Button | Endpoint |
|---|---|---|---|---|
| New | `AwaitingRestaurant` | Empty | Accept / Can't | `accept` / `reject` |
| In the kitchen | `Accepted` | 1 segment | Start cooking | `start-preparing` |
| In the kitchen | `Preparing` | 2, open centre | Food is ready | `mark-ready` |
| On the counter | `ReadyForPickup` | 2, solid centre | None. It leaves the board when the agent takes it | None |

- Each ticket shows only fields the API sends: order id, first name, order time, dishes, food total, answer-by time, and
  the agent's first name and status.
- In the kitchen column, the filled button marks the ticket to finish first: the one whose agent is already there.
- The order number is the database id, so it will grow past two digits. The ticket has room for five.
- The API also allows `mark-ready` straight from `Accepted`, for dishes that need no cooking.
- The dots on a ticket open "Cancel this order", which works until the food is handed over.

#### A new order never takes the screen

![The order bar in four states, the two reason pickers, the owner's phone and a late
ticket](otlob-2026-12/31-owner-new-order.webp)

A cook may be tapping "Food is ready" at the moment an order arrives, so nothing covers the board and nothing moves.

- The order joins **the end of the New column**. A **bar on every page**, the menu included, says how many are waiting
  and shows the time left on the oldest.
- The bar is aubergine at first. For the last three minutes it turns **hibiscus** and the sound repeats faster.
- **Sound needs one tap first.** Browsers block it until then, so the app shows "Sound is off" and doesn't fail
  silently.
- The Owner API can't push, so the app asks for new orders every few seconds.
- **Late:** the answer-by time is ten minutes after the order. Nothing cancels automatically before Phase 11, so the
  ticket says "Late by 3 minutes. You can still accept it".
- **Reasons:** before accepting, a dish ran out, too busy, closing or another reason. After accepting, a dish ran out, a
  problem in the kitchen or another reason. "Another reason" needs a note, and the customer never sees that note.

#### The menu during service

![Menu with one switch per dish, a ten-second undo and the dish editor](otlob-2026-12/32-owner-menu.webp)

- One switch per dish. **Undo stays for ten seconds** in its own strip, so it never covers a switch.
- Dishes that are off move to the top, so nobody forgets them.
- Deleting is permanent in the API. The question therefore offers "Turn it off" as the other answer.
- A new price applies at checkout, even to dishes already on someone's tray. The editor says so.

#### Hours, pausing and past orders

![Opening hours, pausing orders and order history](otlob-2026-12/33-owner-hours-and-history.webp)

- One opening range for every day, because that is what the API stores. It may pass midnight.
- A pause has no end time yet, so the app keeps showing it until someone starts again.

#### Quiet nights and bad connections

![Nine states: no orders, loading, offline, conflict, paused, closed, choosing a kitchen, not listed, no
kitchen](otlob-2026-12/34-owner-states.webp)

- When the connection drops, the last board stays, greyed out and with its time. Its buttons are off.
- When someone else changed the order first (`409`), the app says what happened and refreshes that ticket.
- **Choosing a kitchen and "No kitchen on this account"** keep these words, but board 45 shows the page around them.

#### The phone, a tablet held upright, and the small windows

![The owner's phone: menu, one dish, past orders and hours; a tablet held upright; the account
window](otlob-2026-12/38-owner-phone-and-upright-tablet.webp)
![A new dish, two past orders, the dots menu, the dish that ran out, saved hours and the
strips](otlob-2026-12/39-owner-dishes-past-orders-and-windows.webp)

Approved on 28 December 2026.

- **A late order keeps the red ring with "!".** Red on a ring means that there is a problem with this order, for the owner
  as well as for the admin.
- **After "A dish ran out"** the same window asks which one. It isn't a strip, because a strip would push the tickets away
  from the cook's finger.
- **One strip at a time** under the order bar: a lost connection, then paused, then sound.
- **The account button is an icon.** The letter "S" on boards 30, 32 and 33 needs a name that Identity doesn't send.
- **"It's ready now"** is behind the dots, for food that needs no cooking.

#### At the door of the kitchen

![Eight states: coming in, sign-in that didn't finish or isn't available, signed out, going out, a session that ended, a
kitchen that didn't load, page not found](otlob-2026-12/45-owner-at-the-door.webp)

Approved on 28 December 2026.

- **The tiles of the sign-in page, at night.** Going from Identity (board 68) into the kitchen app feels like one place.
- **When a working device falls out, it says that new orders don't ring.** Otherwise a kitchen misses orders and doesn't
  know why.
- **"No kitchen on this account" and "Which kitchen is this device for?"** stand on the same white sheet. Their words are
  still those of board 34.
- **Page not found keeps the rail or the tabs,** because the kitchen is open.

#### "Show" points at the order

![A line around order 43 after a tap on Show, how it fades, and a red one around a late
order](otlob-2026-12/46-owner-show-points-at-the-order.webp)

Approved on 29 December 2026. It isn't built yet.

- **Without it, "Show" can look broken.** When the order is already on the screen, nothing visible happens.
- **A line, not a blink or a jump.** No button moves away from the cook's finger, and "Accept" works while it shows.
- **Red in the last three minutes and when late,** like the order bar.

### Later, when the backend can support it

![Kitchen board with cooking times, notes and the agent's distance](otlob-2026-12/35-owner-later-kitchen.webp)
![Menu that turns off dishes by ingredient](otlob-2026-12/36-owner-later-menu.webp)
![Closing receipt, rush dial, owner's phone and opening day](otlob-2026-12/37-owner-later-closing-and-rush.webp)

- **A cooking time when accepting,** so the promise to the customer comes from the cook. Notes per dish and the agent's
  distance join the ticket.
- **"Out of kofta?"** lists every dish it will turn off, lets the cook keep some on, and can still be undone.
- **The rush dial** slows the kitchen down before closing it, and a pause ends by itself.
- **The closing receipt** and opening day need daily figures and Phase 8 onboarding.

---

## Admin

### Tonight

![Night map with five orders that need a person](otlob-2026-12/40-admin-tonight.webp)

- The first screen is the list of orders nobody else can fix. Everything that moves by itself stays quiet.

### One stuck order

![Side-by-side timelines and a panel of consequences](otlob-2026-12/41-admin-one-order.webp)

- Before acting for someone, the admin sees exactly what each person will be told.

### Kitchens, agents and patterns

![Kitchens](otlob-2026-12/42-admin-kitchens.webp)
![Agent applications](otlob-2026-12/43-admin-agents.webp)
![Patterns](otlob-2026-12/44-admin-patterns.webp)

- A new restaurant's ring fills as its owner, hours, menu and photos arrive.
- Each chart has a headline that states the finding, and one card with what to do about it.

---

## Design system

### The mark

![The mark, app icons and where it comes from](otlob-2026-12/50-the-mark.webp)

- The cuts are slanted. Straight cuts looked like a crosshair.
- The logo is always one colour with a dish in the middle. Four colours at once looked like other companies' logos.

### Colour and type

![Colour and type](otlob-2026-12/52-colour-and-type.webp)

| Colour | Day | Night | Means |
|---|---|---|---|
| Hibiscus | `#B5123E` | `#F0567A` | The brand, and the main button **in the customer app**. In the other three apps only late, stuck or destructive |
| Aubergine | `#6A3F8F`, tint `#EEE7F5` | `#E2B0EC`, tint `#46285C` | New and accepted |
| Saffron | `#FFC233` | `#FFC233` | Open, cooking, selected |
| Nile blue | `#1B6FD0` | `#5B9BE8` | Moving, and agents |
| Mint green | `#23813F` | `#4FBF73` | Done, cash agreed |
| Plum | `#2A0F22` | `#FFF6FA` | Text, and the main button in the three work apps |
| Empty segment edge | `#9A8693` | `#8A6A80` | Not reached yet |

Before the review, hibiscus was the button, the first stage and the alarm at once. Aubergine took over the first stage.

Saffron has three helpers:

| Token | Value | Use |
|---|---|---|
| `saffron-deep` | `#8A5A00` | Text on the tint |
| `saffron-tint` | `#FFF1CC` | Soft backgrounds |
| `saffron-chart` | `#D99200` | Charts only |

Measured contrast (WCAG asks for 4.5:1 for text and 3:1 for outlines and icons):

| Pair | Ratio |
|---|---|
| Plum text on white, and the edge of a filled segment | 17.6 |
| Plum text on saffron | 10.9 |
| White text on aubergine | 7.7 |
| White text on hibiscus | 6.7 |
| White text on Nile blue | 5.0 |
| White text on mint green | 4.9 |
| Aubergine, hibiscus and saffron-deep text on their tints | 6.4, 5.6, 5.3 |
| Secondary text on white, at night on a card | 7.0, 8.1 |
| Outlines at night on a card (lighter hibiscus `#F0567A`) | 4.8 |

A filled segment beside an empty one, which is now white by day and `#371730` at night:

| | Aubergine | Saffron | Nile blue | Mint green | Hibiscus (stuck) |
|---|---|---|---|---|---|
| Day, fill | 7.7 | **1.6** | 5.0 | 4.9 | 6.7 |
| Night, fill | 8.8 | 9.8 | 5.5 | 6.8 | 4.8 |

| Edges | Day | Night |
|---|---|---|
| Filled edge beside empty edge | 5.2 | 3.6 |
| Empty edge on its background | 3.4 | 3.4 |

- **Saffron's fill can't reach 3:1 by day, so it isn't asked to.** The lightest shade that does is an ochre near
  `#C98500`, and it no longer looks like saffron. The heavy edge beside the thin one gives 5.2:1 for every colour.
- The stage colours passed a colour-blindness check, by day and at night. Saffron was checked as `#D99200`.
- Hibiscus and mint green look alike to some colour-blind people. A stuck order therefore also has a slipped segment, a
  "!" and words. Never use colour alone.

**Fonts.** Headlines use **Baloo Bhaijaan 2**, weight 800. So does **one large number per ticket or screen that never
changes while you look at it**: the order number, or the 485 at the door. Every other number is in **Readex Pro**:
prices, timers, tables and quantities.

**Timers need fixed-width digits, and the font can't provide them.** `font-variant-numeric: tabular-nums` does nothing
in Readex Pro, because the font has no such digits. Give each digit of a timer or a column its own cell of equal width,
and set `dir="ltr"` on the whole number, or the cells swap places inside Arabic text.

| Display font | For | Against |
|---|---|---|
| **Baloo Bhaijaan 2** (chosen) | Round like the ring, equally heavy in Arabic and Latin | Wide: 11% wider than Lalezar in English, 20% in Arabic. Titles are 8% smaller to make room |
| Alexandria | Calm and modern | Looks like many other apps |
| Lalezar | Strong character | Drawn from old Iranian film posters, so it looks like a period piece |

### Parts, pictures and motion

![Parts in day and night](otlob-2026-12/53-parts.webp)
![Illustrations, skylines and floor-tile patterns](otlob-2026-12/54-illustration-and-pattern.webp)
![Motion](otlob-2026-12/56-motion.webp)
![Bag, shop door, lock screen and road](otlob-2026-12/55-out-in-the-street.webp)

- The pattern comes from the cement floor tiles of old Cairo flats, where quarter circles meet to make rings.
- The skyline has flats, pigeon lofts, laundry lines and the Cairo Tower.

---

## What it needs from the backend

Checked on 23 December 2026 against the Customer, Delivery, Admin and Owner API contracts. The Owner API (Phase 6) was
finished that day, so several owner rows are now in place.

| Design | In place today | Still needed |
|---|---|---|
| The ring on every order | All order states | The time of each stage (6b, B1), an arrival range |
| Open and closed plates | `isActive`, which means "open now" | Opening and closing times, and "closed for now" (6b, B1) |
| Landmark, voice note, flat, map pin | Street, city, building, floor | Everything else on the address |
| "Which note will you use?" | Nothing; there is no payment model | The note, the change, and a delivery fee |
| Cancel until the food leaves | Customers can cancel only while `Placed` | A decision about who pays for cooked food |
| Search, dish options, ratings | A list of restaurants and their dishes | All of it |
| Order again | Past orders with dish names and prices | Product ids on past order lines (6b, B1) |
| Watching the scooter | Agents already send their location | The agent's name (6b, B1), and a way for the customer to read the location |
| Agent pay, cash and change | Claim, arrive, pick up, deliver, release, fail | Order total and dish count (6b, B2). Pay, distance, tips, shift totals |
| Owner app, day one | Owner API: all of it | Nothing |
| Owner board, later | Active orders with an answer-by time and the agent's first name | A cooking time when accepting, notes per dish, the time of each stage, how far away the agent is, dish categories |
| Rush dial | Owner API: pause and resume | A pause that ends by itself, and "busy, +10 minutes" |
| "Kofta is out", dish photos, closing receipt | Owner API: marking one dish unavailable, order history | Ingredients, photo upload, daily figures |
| Control room, including the stuck ring | Acting on one order; approving agents | Every list, map and chart; a rule for "stuck"; sending a chosen agent; application papers |
| New restaurant ring | Nothing in the Admin API; onboarding is planned for Phase 8 | Whether owner, hours, menu and photos are each complete |
| Rush-hour discount for waiting | Nothing | Delivery slots and a discount rule |
| Lamma, 4-digit sign-in | Nothing | New features from the start |

Sign-in screens belong to `Talabat.Identity`, so that design is applied there and not in the apps. Later features such
as Arabic, search, maps and payments also need a change to the constitution's Scope Guard when their phase starts.

---

## Build order

[`ROADMAP.md`](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md) decides the order, and its [Design
coverage](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md#design-coverage) table maps every board to a
phase. In short:

| Phase | What it builds |
|---|---|
| 6b | Colours, fonts, the ring and shared parts, then every existing Customer and Delivery screen, and the Identity pages |
| 7 | The Owner app, [day-one screens only](#phase-7-day-1-scope) |
| 8 and 9 | The Admin app with its charts, and the Owner app's receipt, opening day and photos |
| 9b | Arabic and night mode |
| 14 to 19 | Money at the door, maps, search and ratings, honest times, messages, and Lamma |

---

## Known UX Edge Cases (Deferred to Later Phases)

The review found these too. They are written down so they aren't forgotten. **None of them is drawn yet.** Each one is
settled in the phase that builds its screen, listed under Design coverage in `ROADMAP.md`.

**Customer app**

- [ ] **Dishes from two restaurants.** Search by dish makes this common. A cart holds one restaurant, and the backend
      refuses a second. Today's app already asks "Clear Cart & Add" or "Keep Current Cart". The new design needs its own
      version.
- [ ] **A long Lamma order.** Keep the total and the button fixed at the bottom, and fold each person's dishes.
- [ ] **Voice notes.** Limit them to 15 seconds, keep them optional, and fall back to text when there is no microphone.
- [ ] **Paying without cash.** Cards, wallets and split payments. Every payment screen here assumes cash.

**Delivery agent app**

- [ ] **A weak signal at the door.** The agent should be able to finish "Cash in, food out" offline. The app saves the
      step and sends it when the signal returns. Decide first what happens if the server then refuses it.

**Admin app** (the backend part comes first, in Phase 8)

- [ ] **Two admins on one stuck order.** The data is already safe, because the second change gets `409`. Show who is
      handling the order, so nobody phones the same customer twice.

---

## What you should know

- **The name belongs to someone's history.** Otlob was an Egyptian food-ordering service founded in 1999. Its owner,
  Delivery Hero, [renamed it Talabat in September 2020](https://www.menabytes.com/talabat-otlob-rebrand/). That is fine
  for a learning project. A public launch needs a trademark check first. I couldn't confirm who holds the name today.
- **Nobody has used this yet.** These are pictures, not running code, and no real customer, cook or agent has tried
  them. Test two things first: whether a cook notices the new-order bar in a loud kitchen, and the cash screen with an
  agent.
- **The Arabic needs a native copywriter,** including the slogan. It is written in Egyptian dialect and hasn't been
  reviewed.
- **Some screens are business promises.** Paying an agent for a failed trip, free cancelling while food cooks, and a
  person answering the phone all need someone to agree first.
- **Baloo Bhaijaan 2 is a new font** for the project. Readex Pro is already there, but its Arabic subset has to be
  added.
- **It changes together with the code rules.** A new colour or size goes into this report and `DESIGN.md` in the same
  PR.

---

## Files and credits

- Boards: [`otlob-2026-12/`](otlob-2026-12/)
- Editable source: [`otlob-2026-12/source/`](otlob-2026-12/source/). Open `page.html?b=c1` in a browser; `c1` to `c9`
  are customer boards, `a1`–`a2` agent, `f1`–`f9` the first version (60 to 68), `o1`–`o5` and `o9`–`o12` owner on day one (30 to 34, 38, 39, 45 and 46),
  `o6`–`o8` owner later, `d1`–`d5` admin, `b0`–`b8` brand. It needs an internet connection for the fonts and some photos.
- Illustrations, maps, skylines and banknotes were drawn in code for this report. The banknotes are simplified.

All photos are CC0 or public domain, from Wikimedia Commons:

| Author | Photos |
|---|---|
| Benoît Prieur | Cairo Grill cover, lentil soup, hummus, kebab plate |
| Sarah Stierch | Nile Pizza cover, margherita |
| Делфина | Mixed grill plate |
| Andy Li | Chicken shawarma, tawook with rice, iced karkadé |
| SpencerWMartin | Baked penne |
| Basak | Künefe |
| Miansari66 | Ful medames |
| Daderot | Sautéed chicken |
