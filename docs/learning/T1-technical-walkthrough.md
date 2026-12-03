# T1 — Technical walkthrough: frontend governance for Phase 3

Ticket: [frontend #6](https://github.com/engakhattab/talabat-frontend/issues/6). Docs and one CI line only, so this is
the short form: sections 1 and 3.

## 1. Domain and business intent

T1 changes no screen and no API call. It changes the **rules** the next eight tickets are built by, so that no Phase 3
code is written under a constitution that contradicts how Phase 3 is actually run (design D4).

Decisions fulfilled (`specs/006-customer-order-tracking/design.md`):

- **D1 / G1, G2: the design reference.** The constitution goes from v1.1.0 to **v2.0.0**. It is a MAJOR bump because a
  principle is redefined and a design system removed, which is the constitution's own definition of MAJOR. Principle
  VIII loses the word "FoodDash" and its token list. It keeps every accessibility rule: 320/768/1280px, 200% zoom,
  42/56px touch targets, logical properties. `talabat-web/DESIGN.md` (direction A, "Cairo evening market", design D5)
  becomes the only design reference. **Why move the tokens out?** If colours and fonts sit in the constitution, every
  colour change needs a formal amendment. The constitution should state *that* there is one reference and what
  accessibility it must meet, not *what* the colours are. `fooddash-DESIGN.md` and `genesis-DESIGN.md` are deleted:
  a design file left "for reference" is a second source an agent can follow by mistake. Git keeps their history.
- **D2 / G3: Git discipline.** v1.1.0 required "exactly one commit per phase". That squashes away the failing-test
  (red) commit that proves a test came first. Principle X now points at `ROADMAP.md` working rule 5: an integration
  branch per phase, one branch and PR per ticket, one final PR into `master`. Every PR merges with a **merge commit**,
  so the red commits survive. Quality Gate 5 now points at `ROADMAP.md` rather than the old
  `talabat-angular-plan-v2.md`. `CLAUDE.md` and `AGENTS.md` no longer carry a phase number. A copied status line goes
  stale, so there is one place, `ROADMAP.md`, kept current.
- **D3 / G4: learning walkthroughs.** The backend's rule is adopted as an **adapted copy**, not a link, because an
  agent working in this repo would not open the other one. Section 2 of the format describes the Angular flow
  (route → guard → page → store → generated `api-*` service → interceptors → `AppError` → four view states). Section 4
  names frontend concerns: polling and cleanup, zoneless change detection, accessibility, RTL. The constitution gains
  Quality Gate 6: a change is not done without its walkthrough.
- **CI on ticket PRs** (owner decision, 2026-12-03). Customer CI ran `pull_request` only for PRs into `master`, so a
  ticket PR into `feature/phase-3-customer-tracking` got no merge-result run. That run is what Auto-fix watches, so
  without it Auto-fix would have nothing to act on. This PR's own CI run is the proof the trigger works.

The backend stays authoritative (Principle I is untouched); nothing here changes what the UI computes.

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `.github/workflows/customer-ci.yml` | `pull_request.branches: ['master', 'feature/**']` | CI triggers live in the workflow. It is its own `ci:` commit, first, so the PR that introduces it is also the first to use it. |
| `.specify/memory/constitution.md` | v2.0.0: Sync Impact Report; Principles VIII and X; Decided Standards' design entry; Quality Gates 5 and 6 | The constitution is the binding rulebook and wins over everything else, so the amendment and its record (the Sync Impact Report at the top) go here. Tokens deliberately do **not**. |
| `fooddash-DESIGN.md`, `genesis-DESIGN.md` | Deleted, in the same commit as the amendment | The amendment removes them, so the files and the rule change together. If the files outlived the rule, they would still be readable as current. |
| `docs/adr/0001-replace-fooddash-with-direction-a.md` | New: context, decision, rejected alternatives, impact | The constitution's amendment policy requires a written decision record. It states that it is the **frontend** ADR log, because the backend's ADR-0001 is a different decision and the numbers would otherwise be confused. |
| `docs/learning/README.md` | New: the walkthrough rule and the six-section format, adapted to Angular | Lives beside the walkthroughs it governs, so `docs/learning/` is self-explanatory. |
| `CLAUDE.md`, `AGENTS.md` | Constitution v2.0.0; "Current position: see `ROADMAP.md`"; Git rule 5 with merge commits; the walkthrough line; the FoodDash design source and the stale Phase 11 status removed | These are what an agent reads first. They summarise and point; they don't hold a copy of the status that can go stale. |
| `docs/learning/T1-technical-walkthrough.md` | This file | Quality Gate 6, applied to the ticket that created it. |

Commit trail: `ci: run on pull requests into feature/**` → constitution v2.0.0 (with the deletions) → ADR-0001 →
learning README → `CLAUDE.md` / `AGENTS.md` → review fixes (walkthrough rule worded the same everywhere, ROADMAP link,
root prompt files declared history) → this walkthrough.
