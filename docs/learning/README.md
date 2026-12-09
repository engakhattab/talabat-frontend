# Learning walkthroughs

The project owner's primary goal is to **learn** modern Angular and enterprise frontend engineering against a Clean
Architecture / DDD backend, not only to ship screens. So every change ships a **walkthrough**: a teaching document
that explains what was built, how, and why.

This is an adapted copy of the backend rule (`engakhattab/Talabat_API`, `docs/learning/README.md`), kept here so an
agent working in this repository finds it without opening the other one. The constitution makes it a quality gate
(Quality Gate 6): **a ticket is not done without its walkthrough.**

## The rule (permanent, for every agent and every human)

Any ticket, feature, bug fix or refactor that changes code, tests, contracts, generated clients or configuration ships
a walkthrough **before its PR is opened**. The walkthrough is part of the definition of done, alongside green tests, a
green production build and a committed client. Commit it on the task branch as its own `docs(learning): ...` commit
and link it in the PR body.

- File: `docs/learning/<ticket>-technical-walkthrough.md`. Use the ticket id when there is one (`T3-...`); otherwise
  the branch slug (`fix-callback-redirect-technical-walkthrough.md`).
- Language: English, using the glossary terms in the backend's
  [`CONTEXT.md`](https://github.com/engakhattab/Talabat_API/blob/main/CONTEXT.md) (*Customer Order Status*, *Cart*,
  *Checkout*, …) so screens and APIs speak the same language.
- Pure documentation or tooling-only changes need a short walkthrough (sections 1 and 3 only).
- The older per-phase learning guides and reports under `docs/` stay as history; new work uses this format.

## Required sections

1. **Domain and business intent**: the ubiquitous-language terms involved, and every business rule or design decision
   fulfilled or revised (rule IDs, design sections such as `D12`, ADRs). Say which rules the **backend** enforces and
   which the UI only reflects: the backend is authoritative (Principle I).
2. **Flow through the app**: how a user action travels and comes back:
   route (lazy `loadChildren`) → guards (`authGuard` before `profileGuard`, returning `UrlTree`) → page component →
   store (signals, `computed`, `linkedSignal`, `resource`) → generated `api-*` service → interceptors (correlation id,
   bearer token on exact origin + path match, ProblemDetails) → backend, and back: response or typed `AppError` /
   `AppErrorCode` → the four view states (loading, error, empty/not-found, data) → template (`@if` / `@for`).
   Cover the read side the change affects too.
3. **File-by-file breakdown**: every file created, modified or deleted (production *and* tests, generated clients and
   config). For each: what changed, and **why it lives there**: app vs feature vs `core-*` vs `shared-*` library and
   the dependency direction, page vs presentational component, store vs component state, `input()` / `output()`
   boundaries, why a token lives in `@theme`, and so on.
4. **Tricky concepts and decisions**: the frontend edge cases and the reasoning behind them, such as polling intervals,
   backoff and cleanup (stop on terminal state, hidden tab, destroy); zoneless change detection and what triggers a
   render; race conditions between a refetch and a user action (409 handling); session and token lifetime;
   accessibility (focus management, `aria-live`, touch targets, 200% zoom); RTL readiness with logical properties; and
   trade-offs not taken.
5. **Commit trail**: the red / green / contract-regeneration / docs commits and what each proves.
6. **Self-check questions**: 3 to 5 questions the owner can answer to confirm understanding.

Teach rather than just list. A good walkthrough lets the owner rebuild the change from scratch and defend each
decision in a code review.
