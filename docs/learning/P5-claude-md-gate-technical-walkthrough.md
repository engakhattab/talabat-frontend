# P5: `CLAUDE.md` catches up with T4–T8 before the Phase 5 gate

This is a short walkthrough because the change is docs only.

## 1. Domain and business intent

Ticket sessions may not edit `CLAUDE.md`; the orchestrator owns it. Tickets T4–T8 (#45–#49) and the backend fixes B2
and B3 (engakhattab/Talabat_API#64, #66) changed several facts that every agent reads first:

- The Delivery app now has the Delivery Agent's whole journey:
  - sign-in and the *Delivery Agent Application* states;
  - *Availability*;
  - the queue and *Claim*;
  - the active *Delivery* lifecycle, with *Release* and *Delivery Failure*;
  - history.
- Delivery routes run `authGuard`, then `deliveryAccessGuard`. A person without the `DeliveryAgent` role goes to
  `/application`. The role is read from the ID token, which Identity fills since B3.
- The Delivery app has its own typed error codes (`DeliveryErrorCode`, design D22).
- T8 added a second Playwright suite and renamed the workflow to `frontend-ci.yml`.

The backend stays authoritative. These edits only describe where each rule lives.

## 3. File-by-file breakdown

- **`CLAUDE.md`** (modified):
  - **Workspace:** the `delivery` row lists the agent journey, not just the shell.
  - **App layout:** it names the Delivery app's `DeliveryError` / `DeliveryErrorCode` beside the Customer's errors.
  - **Error rule:** each app branches on its own typed code.
  - **Routing rule:** it splits into the Customer guards and the Delivery guards (`deliveryAccessGuard`, roles read
    from the ID token).
  - **Commands:** they add `e2e:delivery:preflight` and `e2e:delivery`. The E2E bullet adds `E2E_AGENT_PASSWORD` and
    `test:e2e-delivery-support`.
  - **CI bullet:** it names `frontend-ci.yml` and the Delivery E2E support stage.
  - **GitHub gotcha:** when `gh`'s GraphQL calls time out from this machine, use `gh api` (REST).
- **`docs/learning/P5-claude-md-gate-technical-walkthrough.md`** (new): this walkthrough.
