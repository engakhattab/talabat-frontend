# Phase 5 · T0 — technical walkthrough

Docs-only change: the governance that lets the Delivery app exist (issue #29, design D10 and D11). Short format
(sections 1 and 3).

## 1. Domain and business intent

The constitution is the frontend's binding rulebook, and its Scope Guard decides which apps may be built. Until now it
listed `delivery` under **Deferred Work**, with two conditions. Both now hold:

- **The `customer` app is complete.** Phase 3 closed milestone M1.
- **The backend approves a Delivery Agent Application.** The Admin API approves, rejects, suspends and reactivates
  agents (`/api/delivery-agent-applications/{userId}/approve`, …). This is what turns an applicant into a **Delivery
  Agent** with the `DeliveryAgent` role.

So T0 amends the constitution from v2.0.0 to **v2.1.0**. It is a **MINOR** bump. Under the constitution's own
versioning policy, MAJOR means a principle is redefined, relaxed or removed. This amendment widens the scope and adds a
standard; it takes no rule away. The Admin and Restaurant Owner apps stay out of scope: starting either one needs a new
amendment.

Three Phase 5 decisions are hard to reverse once code depends on them, so they go into **ADR-0002**, not only into the
design:

- **D2**: the backend publishes the agent enums as **strings** (B1). The frontend never re-types an enum by hand. The
  backend is authoritative for the contract as well as for the data (Principles I and II).
- **D5**: `core-*` becomes **app-neutral**. Each app supplies its own config values, its protected API prefix and its
  error codes. This is Principle III (core libraries stay domain-neutral) applied to a second app.
- **D6**: the Delivery **operations skin** is a section of `talabat-web/DESIGN.md`, and **hibiscus** stays the only
  action colour. This follows ADR-0001 (one design reference).

**D11** settles the glossary: the backend `CONTEXT.md` is the one glossary for both repositories. Terms such as
*Delivery Agent Application* and *Availability* are defined there, and the frontend no longer points at a
`GLOSSARY.md` it never had.

No rule here is enforced at runtime. These documents govern what the later tickets (T1–T8) may build.

## 3. File-by-file breakdown

- **`.specify/memory/constitution.md`** (modified): v2.1.0.
  - The Scope Guard now has **In Scope** (`customer`, `delivery`, with the two conditions and the evidence) and
    **Still Out of Scope** (Admin, Restaurant Owner).
  - The Design System standard names the operations skin (`DESIGN.md` §8.1) and keeps hibiscus as the one action
    colour.
  - A new **Domain Glossary** standard names the backend `CONTEXT.md`.
  - The Sync Impact Report at the top describes this amendment and keeps the v2.0.0 entry under it.

  It lives here because the constitution is the only place a scope change is binding. A design document can propose a
  scope change, but it cannot grant one.
- **`docs/adr/0002-delivery-app-foundations.md`** (new): D2, D5 and D6. It has the same headings as ADR-0001 (status,
  log, constitution, design; Context, Decision, Alternatives rejected, Consequences). The amendment policy requires a
  decision record with the alternatives rejected. An ADR keeps the *why* when the design document is long forgotten.
- **`docs/agents/domain.md`** (rewritten): the engineering skills read this file to find the glossary. It pointed at a
  root `GLOSSARY.md` that does not exist, so agents silently read nothing. It now names the backend `CONTEXT.md` by local
  path and by link, and it lists both ADR logs.
- **`AGENTS.md`** (modified): names constitution v2.1.0.
- **`docs/learning/P5-T0-technical-walkthrough.md`** (new): this file. Phase 5 walkthroughs are named
  `P5-T<n>-…` (D13), so they do not collide with the Phase 3 `T<n>` files.

Deliberately **not** changed:
- **`CLAUDE.md`**: the orchestrator edits it. It still says v2.0.0, a root `GLOSSARY.md`, and `delivery` deferred.
- **The vendored skills under `.agents/skills/`**: they are generic and read a glossary only "if it exists".
- **Older walkthroughs and designs**: they are history.
- **`talabat-web/DESIGN.md`**: §8.1 is written by T3.
