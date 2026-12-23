# Phase 6b · Boards: technical walkthrough

Docs-only change: nine boards and a spec that say what the first version of Otlob shows. Short format (sections 1 and 3).

## 1. Domain and business intent

**The problem.** The approved boards show the finished product. Board 11 has search and ratings, board 12 has a map, and
board 20 has the agent's pay. No API sends any of these. A developer who opens such a board has to guess which parts to
build, and two developers would guess differently.

**The answer is a second set of boards, not a list of exceptions.** "Build board 12 without the map, the fee and the
arrival time" leaves holes that someone must fill on the spot. Boards 60 to 68 are drawn with only the available data,
so the layout is already solved. The Owner app did the same with boards 30 to 34.

**The backend is authoritative (Principle I), and that shaped the pictures.** Three examples:

- The order list sends a status but not who cancelled. So its row says only "cancelled", and the order's own page says
  who did it.
- A delivery that the agent *Released* leaves their history, because `Delivery.Release` clears the agent. So History
  doesn't show it.
- The system doesn't record cash. So "You haven't paid anything" appears after a rejection or a cancellation, where it is
  certain, and never after a *Delivery Failure*.

**When to ask the backend for more.** B1 and B2 add a field only when it is already stored and a screen can't work
without it. *Opening Hours* and the stage times pass that test. The agent's distance doesn't, so it waits.

**Paused is the owner's word.** In `CONTEXT.md`, *Paused* and closed are different states. A customer only needs to know
whether to come back, so a paused restaurant says "Closed for now" and gives no time. It has no time to give.

**Two slides, and why only two.** A slide is slower than a button, so it is worth it only where a mistake can't be undone:
taking the bag, and handing over the food. Arriving at the restaurant stays a button.

**An older issue joins T3.** [talabat-frontend #59](https://github.com/engakhattab/talabat-frontend/issues/59) already
describes the closed-restaurant problem. The spec includes it and names the two places where B1 changes the answer, so
the same work isn't described twice.

## 3. File-by-file breakdown

- **`docs/design/otlob-2026-12/60-…` to `68-….webp`** (new): the boards. 60 to 65 are Customer, 66 and 67 Delivery, and
  68 the `Talabat.Identity` pages.
- **`docs/design/otlob-2026-12/source/first.js`** (new) and **`page.html`** (one line): the editable source. The file is
  wrapped in a block, because all board files share one page and short helper names would collide.
- **`specs/008-otlob-first-version/design.md`** (new): the spec. It holds the stories, the decisions D1 to D34, the
  fields B1 and B2 must add, and the tests each ticket writes first.
- **`docs/design/otlob-design-report-2026-12.md`** (modified): a first-version section for each app, and a section for
  signing in. The older boards are now under "Later".
- **`talabat-web/DESIGN.md`** (modified): the rules that came out of the boards, such as the price and time formats, the
  tray button and the queue that never moves by itself.
- **`CLAUDE.md`, `AGENTS.md`** (modified): agents read these first, so they point to the new boards.
