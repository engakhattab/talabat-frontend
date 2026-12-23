# ADR-0001: Replace FoodDash with direction A (`talabat-web/DESIGN.md`)

- **Status**: Accepted (2026-12-03). **Partly superseded by [ADR-0003](0003-adopt-otlob.md)** (2026-12-23): Otlob replaces
  direction A, and the design report joins `DESIGN.md` as a reference. Still in force: FoodDash stays removed, tokens stay
  out of the constitution, and skins stay inside `DESIGN.md`.
- **Log**: this is the **frontend** ADR log (`engakhattab/talabat-frontend`, `docs/adr/`). The backend repository has its
  own ADR log; its ADR-0001 is an unrelated decision.
- **Constitution**: amendment v1.1.0 → **v2.0.0** (`.specify/memory/constitution.md`)
- **Design**: [`specs/006-customer-order-tracking/design.md`](../../specs/006-customer-order-tracking/design.md), D1 (this
  decision) and D5 (direction A); owner decisions G1 and G2 in §7

## Context

Constitution v1.1.0 named `fooddash-DESIGN.md` as the design system for every application and wrote its tokens and fonts
(6px spacing, Poppins / DM Sans / Roboto Mono) into Principle VIII. `genesis-DESIGN.md` was parked beside it. The owner
rejected FoodDash as a generic template that does not look like a real Egyptian food-delivery product, and chose
**direction A, "Cairo evening market"** for Phase 3 (design D5): a warm cream canvas, one hibiscus action colour,
Fraunces with Readex Pro, and RTL-ready rules.

Because the old principle carried the tokens, every visual change would have needed a constitution amendment, and the
two design files left in the repository would stay as references an agent could follow by mistake.

## Decision

1. Principle VIII becomes domain-neutral: **"Design System, Accessibility & UI Boundaries"**. Its accessibility,
   responsiveness (320/768/1280px, 200% zoom), touch-target (42px customer / 56px delivery) and logical-property rules
   stay unchanged.
2. Tokens and fonts leave the constitution. **`talabat-web/DESIGN.md`** is the single design reference, expressed as
   Tailwind v4 `@theme` tokens. Phase 3 ticket T3 writes it; until then the existing tokens in `styles.css` stay as they
   are.
3. The amendment removes `fooddash-DESIGN.md` explicitly, and `fooddash-DESIGN.md` and `genesis-DESIGN.md` are deleted
   in the same commit. Git keeps their history.
4. App-specific looks (for example the denser operations skin the Delivery and Admin apps will need, with 56px Delivery
   touch targets) become skins **inside** `DESIGN.md`, not separate files.
5. It is a MAJOR bump (2.0.0): a principle is redefined and a design system removed, which is the constitution's own
   definition of MAJOR.

## Alternatives rejected

- **A MINOR bump (1.2.0)**: breaks the constitution's versioning policy.
- **Keeping FoodDash and reskinning it**: keeps the generic template the owner rejected.
- **Reviving `genesis-DESIGN.md`** (for example for the operations apps): it uses DM Sans, which direction A bans, and the
  generic Tailwind indigo `#6366F1` as its primary; it is another product's style.
- **Tokens inside the constitution**: every colour change would need an amendment.
- **Keeping the old design files "for reference"**: a second reference an agent could follow.

## Consequences

- From Phase 3 on, every screen (and Phases 5, 7 and 9 from day one) builds on `talabat-web/DESIGN.md`.
- Between T1 and T3 the constitution names a file that does not exist yet; T2 changes no UI, so nothing is built against
  it in that window.
- Older learning guides and reports under `docs/`, and the one-off prompt files at the repository root
  (`phase-9-fooddash-ui-alignment-prompt.md`, `fooddash-ui-consistency-repair-prompt.md`, …), stay as history: they are
  not governing documents and must not be followed for new work.
- Changing a colour or font is now a `DESIGN.md` change reviewed in a PR, not a constitution amendment.
