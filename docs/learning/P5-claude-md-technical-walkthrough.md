# P5: `CLAUDE.md` follows constitution v2.1.0

A short walkthrough, because this is a docs-only change.

## 1. Domain and business intent

T0 ([#39](https://github.com/engakhattab/talabat-frontend/pull/39)) amended the constitution to v2.1.0. That
amendment brought the `delivery` app into scope (D10) and made the backend `CONTEXT.md` the single glossary (D11).
Ticket sessions may not edit `CLAUDE.md`; the orchestrator owns it. So `CLAUDE.md` still pointed at v2.0.0, at a
Scope Guard that "still lists `delivery` as deferred", and at a root `GLOSSARY.md` that does not exist. Every agent
reads `CLAUDE.md` first. Left as it was, it would tell the agent of each later Phase 5 ticket to stop and ask before
touching the Delivery app.

## 3. File-by-file breakdown

- **`CLAUDE.md`** (modified), three edits:
  - it names constitution v2.1.0;
  - it says the Delivery Agent app is in scope, and that its plan is `specs/007-delivery-agent-app/design.md`, which
    supersedes the old delivery roadmap (D1);
  - it names the backend `CONTEXT.md` as the glossary, beside the frontend `docs/adr/`.

  The line "Only the **Customer** app exists today" stays true until T3 creates the `delivery` app, so this change
  leaves it alone.
