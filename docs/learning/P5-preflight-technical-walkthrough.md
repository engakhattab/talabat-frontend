# Phase 5 preflight — technical walkthrough

Docs-only change: the evidence of the real-token PKCE smoke test (issue #28, design D12). Short format (sections 1 and
3).

## 1. Domain and business intent

Before any Delivery app code exists, the preflight proves that an approved **Delivery Agent** can get a real token and
use the agent API. It also shows what the app will receive. This matters because the Delivery API **authorizes in
layers**, and the **backend** enforces every layer:

- the `delivery.api` scope;
- the `DeliveryAgent` role;
- for deliveries and location, an *operational* agent re-read from the database.

The token in the evidence carries the scope and the role. That is exactly what the app's access guard (T4) will look
for, as a UX check only.

The run confirmed three things the design depends on:

- **Availability arrives as a name.** The API returns `"Available"`, not a number, while the contract says integer.
  That is the defect B1 (#59) fixes before the client is generated (D2).
- **The queue carries no customer data.** A waiting delivery shows the restaurant, the pickup address and the kitchen's
  progress (`fulfillmentStatus`), which matches D7.
- **"No active delivery" is a 404 with `DeliveryNotFound`.** The active-delivery page (T6) will treat it as its
  no-active state, not as an error.

It also found **F1**: delivery timestamps come without a time zone. The backend owns the fix; the owner decides where
it lands.

## 3. File-by-file breakdown

- **`docs/gate/phase-5/preflight.md`** (new): the evidence table P1–P3, how the run was set up, and finding F1. It
  sits under `docs/gate/phase-5/` next to the Phase 3 gate evidence, because the Phase 5 gate note (D25) will join it
  there. It records claims and response shapes only: no token, no password, and the customer phone number redacted.
- **`docs/learning/P5-preflight-technical-walkthrough.md`** (new): this file.

The smoke script itself is not committed. It was a one-off probe. The repeatable version is the Delivery Playwright
suite in T8, which signs in the same way.
