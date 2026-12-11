# Phase 5 preflight evidence (M2, Delivery Agent app)

Issue engakhattab/talabat-frontend#28. Design: `specs/007-delivery-agent-app/design.md` D12, test catalogue P1–P3. This
is the real-token (PKCE) smoke test deferred from Phase 4. Run on 2026-12-10 against the local stack: Identity `:7237`
and Delivery API `:7225`, both built from backend `main` (Phase 4 gate, `80ee5e9`, plus docs-only commits after it).

## Setup

1. `--e2e-provision prepare --output json` (Development, provisioning enabled) created or repaired the test Customer
   (`e2e.customer@talabat.test`), the test Admin (`e2e.admin@talabat.test`, id 3) and the approved, online test Delivery
   Agent (`e2e.agent@talabat.test`, id 4).
2. The test passwords are generated local test values. They live only in a local credentials file **outside both
   repositories** and reach the provisioner and the smoke test through `E2E_*` environment variables. They were never
   committed or printed.
3. A Playwright script drove the real authorization code + PKCE flow:
   - It ran `S256` code challenge, `state` check and the Identity login page, with client `talabat-delivery-spa` and the
     Delivery API Swagger redirect URI (`https://localhost:7225/swagger/oauth2-redirect.html`), scopes
     `openid profile roles delivery.api`.
   - It exchanged the code at `/connect/token` with the verifier.
   - It called the agent endpoints with the access token.
   - It printed claims and responses only. No token or password was printed, and the customer phone number is redacted.

## Results

| # | Check | Result | Evidence |
|---|---|---|---|
| P1 | The test agent signs in through PKCE; the token carries `delivery.api` and the `DeliveryAgent` role | ✅ | token 200, `Bearer`, `expires_in` 900; `aud` `talabat.delivery.api`; `client_id` `talabat-delivery-spa`; `scope` `openid profile roles delivery.api`; `role` `DeliveryAgent`; `sub` present |
| P2 | `GET /api/agent/status` returns 200 with the status as a string on the wire | ✅ | `200 {"status":"Available"}`. The committed contract says `integer`: this confirms the defect B1 (#59) fixes |
| P3 | `GET pending` and `GET active` work with the real token | ✅ | pending `200`, one delivery (`PendingAssignment`, `fulfillmentStatus` `Accepted`, restaurant and pickup fields present, no customer data); active `404` `errorCode` `DeliveryNotFound` (no active delivery) |
| — | Applicant read with the agent token | ✅ | `GET /api/agent/me/application` → `200 {"applicationStatus":"Approved"}` (also an integer in the contract; B1) |
| — | No token | ✅ | `GET /api/agent/status` → `401` |

## Finding for the owner

**F1: delivery timestamps have no time zone on the wire.** The pending delivery's `createdAt` arrived as
`2026-12-09T19:11:21.2442309`, with no `Z` or offset. The Delivery columns are SQL Server `datetime2`, which loses
`DateTimeKind`. The backend `CLAUDE.md` notes the backend restores UTC only for its own ordering checks. A browser
parses an offset-less ISO string as **local** time, so "waiting since" (T5) and the history times (T7) would be off by
the device's UTC offset. The OpenAPI type stays `date-time`, so the fix is in serialization, not in the contract
schema. The owner decides where it goes (before T5 at the latest).
