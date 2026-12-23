# ADR-0003: Adopt the Otlob design for every app

- **Status**: Accepted (2026-12-23, by the project owner)
- **Log**: this is the **frontend** ADR log (`engakhattab/talabat-frontend`, `docs/adr/`). The backend repository has
  its own ADR log with unrelated numbers.
- **Constitution**: amendment v2.1.0 → **v3.0.0** (`.specify/memory/constitution.md`)
- **Design**: the [Otlob design report](../design/otlob-design-report-2026-12.md) and
  [`talabat-web/DESIGN.md`](../../talabat-web/DESIGN.md)
- **Supersedes**: the choice of direction A in [ADR-0001](0001-replace-fooddash-with-direction-a.md), and decision 3 of
  [ADR-0002](0002-delivery-app-foundations.md) where it makes hibiscus the only action colour. Everything else in both
  still stands.

## Context

Direction A gave the Customer and Delivery apps a palette and two fonts. It didn't give the product an identity, and
each app still described an order in its own words. Hibiscus meant the main button, a selected item, an error and a
success. Two more apps are coming (Restaurant Owner in Phase 7, Admin in Phase 9), and everything they add would copy
those problems.

The owner approved a full design for all four apps: 33 boards built around one shared picture, the order ring. It covers
features that later phases will add, so it also needs a rule that stops a picture from becoming a requirement.

## Decision

1. **Otlob replaces direction A in every app and on the Identity pages.**
2. **The UI has one source of truth, in two parts.** The report and its boards say what a screen looks like and what a
   state means. `DESIGN.md` gives the exact values and rules for code. If they disagree, `DESIGN.md` wins on values and
   accessibility, the board wins on layout and content, and the same PR fixes the other one.
3. **A board never brings a feature into scope.** The Scope Guard, `ROADMAP.md` (Design coverage) and the API contract
   decide what may be built. A part with no API is left out, not faked.
4. **The action colour belongs to the app.** Hibiscus in Customer and Identity; plum (`ink`) in Delivery, Owner and
   Admin, where hibiscus then only means late, stuck, an error or a destructive action. The palette itself is the same
   everywhere.
5. **The order ring is a domain-free part of `shared-ui`.** It knows segments and colours. Each app turns its backend
   status into them.
6. **The spacing unit goes from 6px to 4px.** Six can't make the 8, 16 and 20px steps that the boards use, and it also
   stretched line heights.
7. **Two kinds of gradient are allowed:** the drawn sky, and a dark fade under text on a photo or map.
8. **"Otlob" is only the name people see.** Repositories, namespaces, packages and Identity client ids stay "Talabat".
9. **The code moves in Phase 6b**, before the Owner app. Phases 1 to 6 are not reopened.
10. It is a MAJOR bump (3.0.0): Principle VIII named one design file and allowed no other, and now it names two.

## Alternatives rejected

- **Keep direction A and polish it in Phase 9b.** Changing the navigation, joining cart and checkout and rebuilding
  tracking aren't polish, and the Owner and Admin apps would be built twice.
- **Move only the Owner app now, and Customer and Delivery later.** The same order would look different in each app,
  which defeats the ring. The two existing apps share their tokens, so they can't move one at a time either.
- **Put the whole report into `DESIGN.md`.** Pictures and reasons would hide the few values a developer needs.
- **Use only the report.** It explains the design, but it doesn't name every token, size or accessibility rule.
- **Hibiscus as the main button in every app.** In a kitchen or on a scooter, the same colour would mean "press here"
  and "something is wrong".
- **Rename the code to Otlob.** Large and risky, with no benefit for users.

## Consequences

- Until Phase 6b ships, `styles.css` in both apps still holds direction A. `DESIGN.md` §11 says how to handle a fix in
  the meantime, and maps the old tokens to the new ones.
- About 43 component files use token classes, so Phase 6b touches most templates. Routes, stores, guards, polling and
  error handling don't change.
- Tests that encode direction A (the gradient ban, chip colours, button sizes) change in Phase 6b under working rule 3
  of `ROADMAP.md`, and name this ADR.
- The Identity pages live in the backend and share no build step, so their colours are copied by hand.
- Baloo Bhaijaan 2 is a new font for the project (SIL Open Font License).
- The brand name Otlob belonged to a real Egyptian company. That is fine for a learning project. A public launch needs a
  trademark check first (Phase 13).
- Documents that describe FoodDash or direction A stay as history, with a note at the top.
