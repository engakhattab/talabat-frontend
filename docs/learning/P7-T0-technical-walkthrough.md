# Phase 7 · T0: technical walkthrough

Docs-only change: the plan of the Restaurant Owner app, two boards, and the rules that had to change first. Short format
(sections 1 and 3).

## 1. Domain and business intent

**The problem.** Phase 6 gave the *Restaurant Owner* an API. The boards showed the main pages on a landscape tablet, but
not the phone, a new dish, or a past order. Three rules also contradicted the plan. Code written first would have settled
all of that by accident.

**Red on a ring now has one meaning in every work app.** `DESIGN.md` kept the red segment for the Admin app, and board 31
used it for a late order. The owner of the project decided: red means "there is a problem with this order". The *Acceptance
Deadline* comes from the backend, and only the backend decides whether *Acceptance* is still possible (Principle I). The
countdown is a help.

**Polling continues in a hidden tab, only here.** In the other apps, a hidden tab has nobody to inform. In a kitchen the
sound is the message, so stopping would lose orders. SignalR would be faster, but it needs backend events from Phase 11.
With 10 seconds between reads, an order appears after about 5 seconds on average, and the restaurant has 10 minutes.

**The pictures follow the contract.** The account button is an icon, because Identity sends the app a role and no name.
All three fields of a dish are required, because the API requires them.

**"Which dish ran out?" is a step in a window, not a strip.** A strip above the board would push every ticket down while a
cook is tapping.

**Several apps don't make Nx necessary.** The old rule named a number of apps. ADR-0004 replaces it with a reason: a
problem that the Angular CLI can't solve.

## 3. File-by-file breakdown

- **`specs/009-restaurant-owner-app/design.md`** (new): stories, decisions D1 to D31, and the tests each ticket writes first.
- **`docs/adr/0004-owner-app-foundations.md`** (new): the decisions that are hard to reverse, with what was rejected.
- **`.specify/memory/constitution.md`** (modified, v3.1.0): the Scope Guard lets the `owner` app in, 56px targets cover it,
  and the Nx rule changes.
- **`docs/design/otlob-2026-12/38-….webp`, `39-….webp`** (new), **`source/owner-more.js`** (new) and **`source/page.html`**
  (one line): the boards and their editable source.
- **`docs/design/otlob-design-report-2026-12.md`**, **`talabat-web/DESIGN.md`** (modified): the new boards, the meaning of
  red, the layouts by width and the order of the strips.
- **`CLAUDE.md`, `AGENTS.md`** (modified): agents read these first, so they name the new plan and the rule "a picture before
  code". The app's commands are added in T2, when they exist.
- **Backend `ROADMAP.md`** (its own PR): the Phase 7 plan, and SignalR as a required part of Phase 11.
