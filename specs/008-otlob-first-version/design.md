# Phase 6b — Otlob first version Design Document

| | |
|---|---|
| **Status** | **Accepted — 2026-12-23** (owner grilling Q1–Q26; boards approved the same day) |
| **Phase** | 6b: Otlob design in the existing apps, plus three small backend tickets |
| **Roadmap** | [`ROADMAP.md`, Phase 6b plan](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md#phase-6b-plan) |
| **Covers** | The Customer app, the Delivery app and the `Talabat.Identity` pages |
| **Builds on** | [Design report](../../docs/design/otlob-design-report-2026-12.md), [`DESIGN.md`](../../talabat-web/DESIGN.md), [ADR-0003](../../docs/adr/0003-adopt-otlob.md) |
| **Glossary** | Backend `CONTEXT.md`. Terms used here: *Customer Order Status*, *Order Fulfillment*, *Cart*, *Delivery Agent*, *Delivery Agent Application*, *Availability*, *Claim*, *Release*, *Delivery Failure*, *Reason Code*, *Opening Hours*, *Open*, *Paused*. No new terms |
| **Governance** | Frontend constitution v3.0.0. No amendment needed |

## Problem Statement

A customer can order today, but the app doesn't help at the moments that matter. A guest loses the dish they chose when
they sign in. A closed restaurant lets them fill a cart and refuses it at the last tap. After ordering, they see a status
word but not when anything happened or who is bringing the food. "Ready for pickup" sounds as if they must go and
collect it. A past order can't be ordered again.

A Delivery Agent sees waiting deliveries without the cash to collect or the size of the order, and food that is ready
isn't first. One accidental tap on "Delivered" closes an order that is still in the bag. The address has no map link.

Both apps also still wear the old design, while the owner has approved Otlob for all four. Its boards mix today's
features with later ones (search, maps, delivery fees, agent pay), so a developer can't tell what to build now.

## Solution

Both apps and the sign-in pages move to the Otlob design in one phase. **The first version shows only what the APIs can
send after tickets B1 and B2.** Boards 60 to 68 draw exactly that. The older Customer and Delivery boards stay as the
later picture.

| Board | Shows | Built by |
|---|---|---|
| [60](../../docs/design/otlob-2026-12/60-first-market-and-kitchen.webp) | The market and a kitchen | T3 |
| [61](../../docs/design/otlob-2026-12/61-first-tray.webp) | The tray | T4 |
| [62](../../docs/design/otlob-2026-12/62-first-following-an-order.webp) | Following an order | T5 |
| [63](../../docs/design/otlob-2026-12/63-first-after-dinner.webp) | Delivered, receipt, orders, "You" | T5, T6 |
| [64](../../docs/design/otlob-2026-12/64-first-problems-and-states.webp) | Problems, loading and empty states | T3–T6 |
| [65](../../docs/design/otlob-2026-12/65-first-wide-screen.webp) | Wide screens | T3–T5 |
| [66](../../docs/design/otlob-2026-12/66-first-agent-work.webp) | The agent's work | T7 |
| [67](../../docs/design/otlob-2026-12/67-first-agent-hard-moments.webp) | The agent's hard moments and states | T7 |
| [68](../../docs/design/otlob-2026-12/68-first-sign-in.webp) | Sign in, register, sign out, error | B3 |

The order states already match the order ring one to one. Sign-in, stores, polling and error handling stay as they are.
The backend only adds read fields and sorts one list.

## User Stories

### Looking around

1. As a guest, I want to see restaurants as soon as I open the app, so that I can decide before I sign in.
2. As a guest, I want one clear "Sign in" button, so that I know where to start.
3. As a customer, I want open restaurants first, so that I don't fall for a dish I can't order.
4. As a customer, I want to see until when a restaurant is open, so that I know if I have time.
5. As a customer, I want a closed restaurant to say when it opens, so that I can come back.
6. As a customer, I want a paused restaurant to say "Closed for now" with no time, so that nobody promises me one.
7. As a customer, I want to read the menu of a closed restaurant, so that I can plan.
8. As a customer, I want a closed restaurant to stop me from adding dishes, so that I don't build an order it can't take.
9. As a customer, I want the restaurant's photo and description on its page, so that I know where I am.
10. As a customer, I want a dish that ran out to stay visible and say so, so that I don't look for it.
11. As a customer, I want to see how many of a dish I have added, so that I don't add it twice.
12. As a guest, I want the dish I tapped to be in my tray after I sign in, so that I don't have to find it again.
13. As a customer, I want the tray one tap away on every page, with the number of dishes on it, so that I never lose it.

### The tray

14. As a customer, I want the food, the address and the total on one page, so that I can check everything at once.
15. As a new customer, I want to be asked for my address when it is needed, so that signing up stays short.
16. As a customer, I want to know why my phone number is asked for, so that I can decide to give it.
17. As a customer, I want to send one order to another address without changing my default, so that the next order is
    right.
18. As a customer, I want to hear before I send that a dish ran out, so that I can take it off.
19. As a customer, I want to hear before I send that the restaurant closed, so that I don't get an error at the end.
20. As a customer, I want my tray kept when the restaurant closes, so that I can send it later.
21. As a customer, I want to be asked before a dish from another restaurant empties my tray, so that I lose nothing by
    mistake.
22. As a customer whose connection dropped while sending, I want to be told to look in my orders first, so that I don't
    order twice.
23. As a customer on a wide screen, I want the tray beside the menu, so that I see it change.

### Following an order

24. As a customer, I want one picture of where my order is, so that I understand it at a glance.
25. As a customer, I want the time each stage really happened, so that I can trust it.
26. As a customer, I want no arrival time when nobody knows one, so that I am not misled.
27. As a customer, I want to cancel while the restaurant hasn't accepted, so that I can change my mind.
28. As a customer, I want to know until when I can cancel, so that the button never disappears by surprise.
29. As a customer, I want "ready" to say who comes for the food, so that I don't go to the restaurant.
30. As a customer, I want my agent's first name, so that I know who is at the door.
31. As a customer, I want to be told how much cash to have ready, so that the handover is quick.
32. As a customer with two active orders, I want to see both, so that neither is forgotten.
33. As a customer who lost connection, I want the last known state with its time, so that I am not left with nothing.

### After the order

34. As a customer, I want a clear moment when my food arrives, so that I know the order is finished.
35. As a customer, I want a receipt later, so that I can check what I paid.
36. As a customer, I want to order the same again, so that I don't have to rebuild it.
37. As a customer, I want "Order again" to use today's prices and say what is missing, so that nothing surprises me.
38. As a customer, I want "Order again" never to send by itself, so that I always have the last word.
39. As a customer whose order was refused, I want the reason and to know that I paid nothing, so that I can move on.
40. As a customer whose delivery failed, I want the reason, so that I understand what happened.
41. As a customer, I want to change my name, phone and addresses in one place, so that they stay right.

### The agent's work

42. As a Delivery Agent, I want food that is ready first in the list, so that it doesn't get cold.
43. As a Delivery Agent, I want to see the cash and the number of dishes before I take an order, so that I know what I
    accept.
44. As a Delivery Agent, I want the list to stay still, so that I never tap the wrong order.
45. As a Delivery Agent, I want to see that someone else took an order, so that I understand why it is gone.
46. As a Delivery Agent, I want to open the restaurant's address in my map, so that I don't type it.
47. As a Delivery Agent, I want waiting for the kitchen to look normal and not like an error, so that I stay calm.
48. As a Delivery Agent, I want the order number large at the counter, so that I take the right bag.
49. As a Delivery Agent, I want one slide when I take the bag, so that I don't press two buttons beside my scooter.
50. As a Delivery Agent, I want to finish the pickup if the signal dropped halfway, so that I am not stuck.
51. As a Delivery Agent, I want to call the customer when they gave a number, so that I can find the door.
52. As a Delivery Agent, I want the cash amount in the largest type at the door, so that I can read it at arm's length.
53. As a Delivery Agent, I want delivering to be a slide, so that my pocket can't close an order.
54. As a Delivery Agent, I want to give an order back before pickup, so that someone else can take it.
55. As a Delivery Agent, I want to say why I couldn't deliver, so that the customer knows.
56. As a Delivery Agent, I want to be told that an order was cancelled while I was on my way, so that I turn around.
57. As a Delivery Agent, I want my past deliveries with their endings, so that I can look one up.
58. As a person without a Delivery Agent Application, I want to be told how to apply, so that "Sign out" isn't the only
    thing on the screen.

### Signing in

59. As anyone signing in, I want the page to look like the app I came from, so that I trust it with my password.
60. As anyone signing in, I want one sentence when my email or password is wrong, so that I can try again.
61. As a new customer, I want each mistake explained once, next to its field, so that I can fix it.
62. As an applicant, I want to know that a person reads my application, so that I don't expect to start at once.

### Everyone

63. As a person with low vision, I want every screen to work at 200% zoom and with a screen reader, so that I can use it.
64. As a person who can't tell some colours apart, I want every state in words too, so that I never depend on colour.
65. As the owner, I want both apps built from the same shared parts, so that the Owner app in Phase 7 starts from them.
66. As the owner, I want no screen to show something the API didn't send, so that the app never promises what isn't true.

## Implementation Decisions

### Customer

**The market**

- **D1. There is no welcome screen.** A guest lands on the restaurants. "Just order. We've got the rest." and a "Sign in"
  button stand above them.
- **D2. One plum night sky, all day.** The greeting has no time in it: "Hi Mona. Who's cooking?"
- **D3. Open kitchens come first,** then "Closed now". The app asks for 50 restaurants, the largest page the API gives.
- **D4. A closed kitchen can be read but not ordered from.** It says "Opens at 10:00 AM". A kitchen its owner paused says
  "Closed for now", with no time. Customers never see the word "Paused".
- **D5. The kitchen page shows the restaurant's photo and description,** so the menu response must carry them.
- **D6. On a phone, the tray button sits at the top** with the number of dishes on it. The tabs are Market, Orders and
  You.
- **D7. A guest's dish is remembered.** Tapping "+" starts sign-in. Afterwards the dish is added and the person is back
  in the same kitchen. Only the restaurant id, product id and quantity are kept, in `sessionStorage`, because sign-in
  leaves the page.

**The tray**

- **D8. A changed address is for this order only.** The default changes only in "You".
- **D9. The first address is asked for in the tray.** Registration already takes the name, age and phone, so a new
  customer lacks only an address. The phone is optional: "So your agent can call you."
- **D10. The tray reads the menu each time it opens.** A dish that ran out, or a kitchen that closed, shows before
  sending. The photos come from the same read. The server still has the last word: a `422` at checkout shows the same
  state.
- **D11. On screens of 1280px or more, the tray is a column.** It is always there on a kitchen page. In the market it
  appears only when it holds a dish.

**Orders**

- **D12. Cancelling works only while the order is Sent** (`Placed`). The older boards say "until the food leaves the
  kitchen", which isn't today's rule.
- **D13. "Ready" says who comes for the food:** "Waiting for Omar to collect it", or "Waiting for an agent".
- **D14. With several active orders,** the strip shows the newest one and "+1 more". A tap opens Orders.
- **D15. The green "Delivered" screen stays for two hours.** After that the order opens as a receipt.
- **D16. "Order again" never sends anything.** It reads today's menu, adds what is available at today's price, opens the
  tray and says what is missing. It is off while the kitchen is closed. If the tray holds another kitchen's dishes, the
  usual question comes first.
- **D17. Every ending says why.** Only a rejected or cancelled order adds "You haven't paid anything". A failed delivery
  doesn't, because the system doesn't record cash.
- **D18. "Order again" appears** after a delivery, a customer's own cancellation, or a failed delivery. It is left out
  when the kitchen refused or cancelled, because the same order would probably fail again.

### Delivery

- **D19. The words on screen:** tabs Work, Delivery and History, and the button "Take it". The code keeps *Queue* and
  *Claim*.
- **D20. Ready food comes first in the queue, then the oldest.** The backend sorts (B2).
- **D21. The queue never moves by itself.** A delivery someone else took turns grey in place. New ones wait behind "Show
  2 new".
- **D22. Picking up is one slide** that sends `picked-up`, then `out-for-delivery`. If the second call fails, a button
  finishes it.
- **D23. "I'm at the door" is remembered only on the phone.** It opens the cash screen. The slide "Cash in, food out"
  records the delivery.
- **D24. Arriving at the restaurant is a normal button,** because a mistake there costs nothing.
- **D25. A cancelled order says so.** When the active delivery disappears, the app reads the reason from History and
  shows "Order #35 was cancelled".
- **D26. The map button opens Google Maps** with the street, building and city. It never sends the floor, name or phone.
- **D27. A person who isn't an agent** is told how to apply: sign out, then "Create an account" with another email.
- **D28. History can't show an order the agent gave back,** because the server forgets who held it.

### Identity

- **D29. B3 restyles the real pages** and changes no behaviour. They can't show the dish a guest chose, because they
  belong to another site.

### Decided while drawing

These are small and easy to change.

- **D30. Opening hours carry AM or PM.** "Opens at 10:00" read at 8 in the evening could mean tonight.
- **D31. A dish with `isAvailable: false` says "Ran out"** in the menu and in the tray.
- **D32. In the Orders list, a cancelled order says only "cancelled"** and has no "Order again". The list doesn't send
  who cancelled; the order's own page does.
- **D33. An ended order's ring stays empty where the API doesn't say how far the order got,** such as a cancelled one in
  a list.
- **D34. After a lost connection the last data stays,** greyed, with its time.

### What the backend adds

All additive. No migration is expected, because everything is already stored. The tickets choose the field names.

| Ticket | Response | New data | Used by |
|---|---|---|---|
| B1 | Restaurant list and menu | Opening and closing time | D3, D4 |
| B1 | Restaurant list and menu | A way to tell "closed, opens at…" from "closed for now" | D4 |
| B1 | Menu | Open now, photo, description | D4, D5, D10 |
| B1 | Order details | The time of each stage | Boards 62, 63; D15 |
| B1 | Order details | The agent's first name, once assigned | D13 |
| B1 | Order lines | Product id | D16 |
| B2 | Queue and active delivery | Order total and number of dishes | Board 66 |
| B2 | Queue | Ready first, then oldest | D20 |
| B2 | Active delivery only | The customer's first name | Board 66 |

**Privacy:** the queue must not carry the customer's name, address or phone. An agent sees them only after taking the
delivery.

### Modules

- **`shared-ui`** gets the order ring, the stage line, the restaurant plate, the slide, the ticket and the strip. They
  know segments, colours and words, never orders or restaurants. Each app maps its own backend status to them.
- **Both apps** change their tokens together, as
  [`DESIGN.md` §11](../../talabat-web/DESIGN.md#11-moving-the-code-from-direction-a) describes. Guards, stores and polling keep their shape. One route changes: see Customer.
- **Customer:** cart and checkout become one page. `/checkout` redirects to it, so old links work.
- **Contracts:** B1 and B2 are merged first. Then T1 copies both contracts and regenerates both clients in its own
  commit.

### An existing issue is part of this

[talabat-frontend #59](https://github.com/engakhattab/talabat-frontend/issues/59) already describes the closed-restaurant
problem: the menu accepts dishes that checkout refuses. **T3 includes it and closes it.** Its acceptance criteria stay
valid, with two differences, because B1 changes what the menu can say:

- The open state comes from the menu response, not from the restaurant list.
- The page may say "Opens at 10:00 AM". The issue forbade a time only because the contract had none.

### Work order

**B1 → B2 → B3 → T1 → T2 → T3 → T4 → T5 → T6 → T7 → Gate,** strictly one at a time. B1 to B3 are branches off `main`.
T1 to T7 go into `feature/phase-6b-otlob-design`, with one final PR into `master` after the gate.

## Testing Decisions

- **What a good test is here:** it uses the screen as a person does (open, tap, type) and checks what they see, where
  they end up, and which calls reach the generated client. It never checks signals, private state or CSS class names.
- **Seams, all of them in use today; no new one is needed:**
  1. **App pages and routes** with the generated `api-*` services and the auth store replaced by doubles. Everything
     between them and the DOM is real. Covers T3 to T7.
  2. **`shared-ui` components** through their inputs and the DOM, and the test that compares both apps' tokens. Covers
     T2.
  3. **Backend hosts over HTTP** with the contract parity tests, and the Identity page tests. Covers B1 to B3.
  4. **Live E2E** with Playwright against the running backend. Covers the gate.
- **Prior art:** the restaurant menu, checkout and order details page tests; the Delivery queue and active delivery page
  tests with fake timers; the Customer and Delivery contract comparison tests; the Identity register page tests.
- **Test-first:** each ticket commits its tests failing, then makes them pass. A test that encodes direction A changes
  only under ROADMAP working rule 3, and the commit names ADR-0003.

### Test catalogue

**B1 — Customer contract**

1. The restaurant list and the menu send opening and closing times.
2. A restaurant outside its hours, a paused one and an open one can be told apart in the list and in the menu.
3. A paused restaurant outside its hours still counts as "closed for now".
4. The menu sends the restaurant's photo and description, and an empty photo as `null`.
5. Order details send the time of each stage reached, and nothing for the others. A skipped `Preparing` has no time.
6. The agent's first name appears once assigned and disappears again after a release. The last name never appears.
7. Every order line sends its product id.
8. The change is only additive: the parity test passes and no existing field changes.

**B2 — Delivery contract**

9. The queue and the active delivery send the order total and the number of dishes, counted by quantity.
10. The queue lists ready orders first, then the rest, each group oldest first.
11. The active delivery sends the customer's first name. The queue sends no name, address or phone.

**B3 — Identity pages**

12. Sign-in, register, logout and error keep their fields, routes and results.
13. A wrong password shows one sentence that doesn't say which of the two is wrong.
14. A register error shows once, next to its field, without code names.
15. The error page shows no technical detail.

**T1 — Clients**

16. `api:verify` passes for both clients, and both apps still build.

**T2 — Foundation**

17. The ring shows 0 to 4 segments, ready with its solid centre, and an ended one, each with its name for screen readers.
18. Both apps have the same palette. The main button is hibiscus in Customer and plum in Delivery.
19. The slide works by drag, by Enter, and by a tap that asks once.
20. No page title, header or message says "Talabat" to a user.

**T3 — Market and restaurant** (plus the criteria of issue #59)

21. A guest sees the restaurants, the sentence and "Sign in". The tray button is absent.
22. Open restaurants come first, and the app asks for 50.
23. Closed says when it opens. Paused says "Closed for now" and no time.
24. A closed menu can be read, and nothing can be added.
25. A dish that ran out has the words and no button. A dish in the tray shows its quantity.
26. A guest's dish is added once after sign-in, in the same restaurant. A reload doesn't add it again.
27. If adding it fails, because it ran out or the restaurant closed, the app says so.

**T4 — Tray**

28. The tray shows the lines, address and total from the API.
29. Without an address, sending is replaced by the address form. A saved address is used at once.
30. Another address changes this order only. The default stays.
31. A dish that ran out blocks sending until it is taken off. A `422` at checkout shows the same state.
32. A closed restaurant blocks sending and keeps the tray.
33. A dish from another restaurant asks first. "Keep" changes nothing.
34. A lost answer while sending offers "See your orders" and doesn't send again.
35. From 1280px the tray is a column, by the rule in D11.

**T5 — Orders**

36. Each *Customer Order Status* shows its sentence, segments and times.
37. Cancel exists only while `Placed`. A `409` explains itself and shows the new state.
38. Ready names the agent, or says that it waits for one.
39. Delivered shows the green screen for two hours, then the receipt.
40. Rejected and cancelled say "You haven't paid anything". A failed delivery doesn't.
41. "Order again" adds what is available, names what is missing, and never checks out.
42. "Order again" is absent after a refusal, and off while the restaurant is closed.
43. Two active orders show "+1 more".
44. After a failed poll the last state stays, with its time.

**T6 — You**

45. Name and phone can be changed, and the default address set, added and removed.
46. Onboarding opens only for an account without a profile. The welcome screen doesn't exist.

**T7 — Delivery**

47. The queue keeps its order between polls, greys a taken delivery and offers "Show 2 new".
48. Losing a claim race says that another agent took it.
49. The pickup slide sends both calls in order. If the second fails, a button sends only that one.
50. While the kitchen isn't ready, the slide is replaced by "Wait for the bag" and returns by itself.
51. "I'm at the door" calls no API. "Cash in, food out" records the delivery.
52. The map link carries the street, building and city, and nothing else.
53. "Call" is absent without a phone number.
54. A delivery cancelled on the way shows its reason.
55. A person without an application reads how to apply.

**Gate**

56. All suites, `api:verify` and both production builds are green.
57. Live E2E of both apps passes.
58. Every screen works at 320, 768 and 1280px, at 200% zoom, and has an RTL screenshot.

## Out of Scope

Nothing below may appear on a screen, not even greyed out. `ROADMAP.md`, Design coverage, says when each one comes.

- **Customer:** search, categories, ratings, arrival times, delivery fee, "which note will you use", maps, Lamma, calling
  or messaging anyone, tips, address names (Home, Work), flat number, landmark, voice note.
- **Delivery:** pay, distance, shifts, the customer's area in the queue, a map inside the app, messages, support phone.
- **Both:** Arabic, night mode, and a sky or greeting that follows the hour (Phase 9b).
- **The Owner and Admin apps:** Phases 7 and 9.
- **More than 50 restaurants:** sorting and paging on the server come with search in Phase 16.
- **Who pays for food cancelled while it cooks:** nobody has decided, so cancelling stays as it is today.

## Further Notes

- **Before the gate:** the shared test agent has held delivery 2 since 2026-12-11, which blocks the live Delivery E2E
  suite.
- **The people, places and prices on the boards are examples.** Some follow the seed data.
- **Two contract facts shaped the boards.** An order the agent released leaves their history, and the order list doesn't
  say who cancelled. Neither is worth a contract change now.
- **When this file and a ticket disagree, this file wins.** Correct the ticket.
