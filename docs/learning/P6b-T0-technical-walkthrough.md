# Phase 6b · T0: technical walkthrough

Docs-only change: Otlob becomes the design of every app, and the UI gets one source of truth. Short format (sections 1
and 3).

## 1. Domain and business intent

**What was decided.** The project owner approved the Otlob design on 23 December 2026. The record is
[ADR-0003](../adr/0003-adopt-otlob.md), and the constitution moves to **v3.0.0**.

**One source of truth, in two parts.** A picture and a rulebook answer different questions:

| Question | File |
|---|---|
| What does the screen look like? What does a state mean? | The [design report](../design/otlob-design-report-2026-12.md) and its boards |
| Which value do I type in code? | [`DESIGN.md`](../../talabat-web/DESIGN.md) |

Two files can disagree, so the rule says who wins: `DESIGN.md` on values and accessibility, the board on layout and
content. Without that sentence, each developer would pick the answer they like.

**A board isn't a feature list.** The boards show the finished product: search, maps, tips. The backend is authoritative
(Principle I), so a screen shows only what the API sends. The Scope Guard and the *Design coverage* table in
`ROADMAP.md` decide when each part is built.

**The order ring and the glossary.** The ring draws the *Customer Order Status* and the *Order Fulfillment* status. It
doesn't add states of its own. `shared-ui` stays domain-free (Principle III): the ring knows "two segments, saffron",
and each app decides that this means `Preparing`. On screen a *Cart* is a "tray" and a *Restaurant* is a "kitchen", but
code and docs keep the glossary terms.

**Why a MAJOR version.** Principle VIII said that `DESIGN.md` is the single design reference and that no other may be
followed. Naming a second one redefines the principle, and the constitution's own policy calls that MAJOR.

**Why the action colour is a role and not a colour.** In the Customer app the main button is hibiscus. In a kitchen,
hibiscus must mean "late" or "stuck", so the main button there is plum. Templates ask for `action`, and each app sets it
once. The palette stays the same in every app, so the test that compares the two token blocks still makes sense.

**What this change doesn't do.** No code, style or test changes. `styles.css` holds direction A until tickets T2 to T7,
and `DESIGN.md` §11 covers the time in between.

## 3. File-by-file breakdown

- **`talabat-web/DESIGN.md`** (rewritten): tokens, contrast, type, spacing, components, skins and motion. The section
  numbers that code comments point at (§2, §2.1, §6, §7, §8.1) keep their subject, so those comments stay correct.
  Values come from the source of the boards. The last paragraph lists the few things added for accessibility that no
  board shows.
- **`docs/design/otlob-design-report-2026-12.md`** and **`docs/design/otlob-2026-12/`** (new in the repository): the
  report, its 33 boards and their editable source. They lived on one computer until now, where worktrees and CI couldn't
  see them.
- **`docs/adr/0003-adopt-otlob.md`** (new): the decision, the alternatives rejected and the consequences. The amendment
  policy requires a record like this.
- **`docs/adr/0001-…md`, `docs/adr/0002-…md`** (status only): what ADR-0003 replaces, and what still stands. The
  original text isn't edited, because an ADR records what was decided at the time.
- **`.specify/memory/constitution.md`** (v3.0.0): Principle VIII, the Design System and Product Name standards, and a
  Scope Guard line about boards. It lives here because only the constitution binds every ticket.
- **`CLAUDE.md`, `AGENTS.md`, `docs/agents/domain.md`** (modified): agents read these first, so they point to the two
  files.
- **`specs/006-…/design.md`, `specs/007-…/design.md`** (a note at the top): the look is replaced, and the behaviour
  still stands.
- **Eight older guides and prompts** (a note at the top): they tell the reader to follow FoodDash. They stay as history,
  and the note stops anyone from following them.
