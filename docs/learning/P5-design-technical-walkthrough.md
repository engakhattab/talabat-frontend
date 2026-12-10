# Phase 5 design — technical walkthrough

Docs-only change: the accepted Phase 5 design document. Short format (sections 1 and 3), as `docs/learning/README.md`
allows for pure documentation.

## 1. Domain and business intent

Phase 5 builds the **Delivery Agent** app. The glossary terms it uses come from the backend `CONTEXT.md`, which the
design names as the single glossary for both repositories: *Delivery Agent*, *Delivery Agent Application*,
*Availability*, *Delivery*, *Claim*, *Release*, *Pickup*, *Hand-over*, *Delivery Failure*, *Order Fulfillment* and
*Reason Code*.

The design follows rules the **backend** enforces, and the UI only reflects them:

- **The lifecycle is strict.** A delivery goes `Assigned → ArrivedAtRestaurant → PickedUp → OutForDelivery → Delivered`
  (backend design `011`). The UI derives its one primary action from the returned `status` and refetches after every
  action (design D17, action matrix).
- **Pickup waits for the kitchen.** Pickup is refused until the fulfillment is `ReadyForPickup` (`FulfillmentNotReady`).
  The UI disables the button and shows the kitchen status, but that is only a UX affordance (D16). A race is still
  handled by refetching.
- **Release and failure.** An agent never cancels. They release before pickup (BR-DEL-017) or fail after it with a
  reason from their own list (BR-DEL-018, BR-FUL-009). The UI offers each one only where the backend allows it (D8,
  D17).
- **Availability.** It belongs to the server (`Offline`, `Available`, `Busy`, `Suspended`). The UI reads it and never
  stores its own copy (D14). That is why backend ticket B1 must first publish these enums as strings: the API sends
  names, but the committed contract said integers (D2).
- **Access.** Every Delivery API route requires the `delivery.api` scope and the `DeliveryAgent` role. Only the
  applicant routes accept a signed-in person who has no role yet. That is what makes the read-only
  `/application` page possible (D3, D23).

The design also records the governance it needs: constitution v2.1.0 (Scope Guard) and frontend ADR-0002 in ticket T0
(D10), and the app-neutral shared foundations with no change to Customer behaviour (D5).

## 3. File-by-file breakdown

- **`specs/007-delivery-agent-app/design.md`** (new): the accepted design, in the `/to-spec` format (problem, solution,
  user stories, implementation decisions D1–D25, testing decisions with a numbered test catalogue, out of scope,
  further notes). It lives under `specs/` next to the Phase 3 design (`006`), because specs are frontend-owned design
  records. The backend `ROADMAP.md` links to it. The tickets will cite its test numbers, the way Phase 3 tickets cited
  §4 of `006`. The same text is published as GitHub issue engakhattab/talabat-frontend#26.
- **`docs/learning/P5-design-technical-walkthrough.md`** (new): this file. The `P5-` prefix keeps Phase 5 walkthroughs
  apart from the Phase 3 `T<n>-` files.
