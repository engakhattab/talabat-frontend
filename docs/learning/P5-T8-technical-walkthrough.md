# P5-T8: The Delivery E2E suite and frontend CI

Ticket: [#37](https://github.com/engakhattab/talabat-frontend/issues/37) · Design:
`specs/007-delivery-agent-app/design.md` (D20, D21, D25; user stories 68–69; test catalogue T8 #67–#71) · Backend:
`specs/012-delivery-test-readiness/design.md` (the Delivery fixtures) · ADR: `docs/adr/0002-delivery-app-foundations.md`.

## 1. Domain and business intent

Glossary terms (backend `CONTEXT.md`):
- A **Delivery** is an agent's job of carrying one order. A delivery in the queue is `PendingAssignment`. When an agent
  **claims** it, it becomes `Assigned`. From there it moves to `ArrivedAtRestaurant`, then `PickedUp`, then
  `OutForDelivery`, and ends `Delivered`.
- The *Order Fulfillment* (kitchen) status gates the pickup. "Picked up" is allowed only when the kitchen has marked
  the order `ReadyForPickup`.
- **Release** hands a claimed delivery back to the queue before pickup.
- A **Delivery Failure** ends the delivery after pickup, with a **Reason Code**.
- **Availability** (`Offline` / `Available` / `Busy`) decides whether an agent may claim.

The ticket proves the Phase 5 gate against the real backend. It does not test the UI in isolation; the unit suites of
T3–T7 do that.

- **D20, the E2E gate suite.** The suite has its own Playwright configuration for port 4300 and drives the backend
  provisioner the same way the Phase 3 Customer suite does. It runs three scenarios on the backend's Delivery
  fixtures:
  - #67: the happy path, with the pickup gate.
  - #68: release.
  - #69: failure after pickup.

  `restore-delivery` always runs at the end. The agent's password comes only from `E2E_AGENT_PASSWORD`.
- **#70, the network audit.** The agent's bearer token may go only to the Delivery API origin under `/api/agent`. This
  is the constitution's "exact origin + path boundary" rule, checked from outside the app.
- **D21, CI.** The Customer workflow becomes `frontend-ci.yml` and builds and tests both apps on every push. The live
  E2E job stays manual.

The backend stays authoritative here too (Principle I). The suite never computes a state. It reads what the API
returns through the screens, and it changes backend state only through the backend's own provisioner operations
(`prepare`, `prepare-delivery`, `advance-order`, `restore-delivery`), which use the real use cases.

The suite found two backend gaps. Both were fixed in the backend, not worked around:
- History returned no `reasonCode` for Failed deliveries. Talabat_API#63 fixed it.
- Identity issued the agent's `DeliveryAgent` role only in the access token. The Delivery app reads roles from the ID
  token, so a real agent could never get past `/application`. Backend ticket B3 fixes it with
  `AlwaysIncludeUserClaimsInIdToken` on `talabat-delivery-spa`. Unit tests could not see this gap, because they replace
  the auth store with a double.

## 2. Flow through the app (as the suite drives it)

Here is how one live scenario runs (`e2e-delivery/delivery-lifecycle.spec.ts`):

1. **Fixtures.** `beforeAll` runs `prepare`, which creates the test Admin and the approved, online test agent with the
   password from `E2E_AGENT_PASSWORD`. Then it runs `prepare-delivery`. The backend answers with one JSON line holding
   the agent's id and email, the restaurant, and two orders: `notReady` (kitchen `Accepted`) and `readyForPickup`. The
   suite reads that line with `parseDeliveryFixtures`, which stops the run if the schema version or the fields drift.
2. **Sign-in.** `signInAsAgent` opens `/queue`. Because the route is guarded, `authGuard` starts the PKCE redirect to
   Identity `/auth/login`. The suite fills in the real login form, Identity redirects to `/signin-callback`, and the
   app returns to `/queue`.

   On the way, `deliveryAccessGuard` checks the `DeliveryAgent` role on the signed-in user (from the ID token). This
   is the step that failed live before B3.

   Tokens live in memory only. A `page.goto` would reload the app and lose the session, so the suite moves with the
   bottom navigation (`openTab`).
3. **Queue.** The queue page reads Availability and `GET /api/agent/deliveries/pending`. The interceptor attaches the
   bearer token because the URL is on `https://localhost:7225/api/agent/...`.

   Both fixtures come from the same restaurant, so the suite finds the right card by its `data-delivery-id`, then
   presses Claim (`POST .../{id}/assign`). The page re-reads Availability (now `Busy`) and navigates to `/active`.
4. **Active delivery.** Each lifecycle button posts one transition, and the page re-reads the delivery. For #67, after
   "Arrived at restaurant", "Picked up" is disabled and the `kitchen-status` line says "Restaurant accepted".

   The suite then calls `advance-order --to ReadyForPickup` in the backend. The page notices the change on its
   own: the active-delivery poll (`activeDeliveryPollMs`, 10 s) re-reads the delivery and enables "Picked up", with
   no reload.
5. **Endings.** The page leaves a one-shot message in `QueueNoticeStore` and returns to `/queue`. The queue's polite
   live region shows that message: "Delivered.", "Released." or "Failure reported.".
6. **History.** `/history` reads `GET /api/agent/deliveries/history` once per visit. The suite checks the record's
   status words and, for the failure, its reason ("Reason: Customer unreachable").
7. **Audit.** Every request was recorded through `NetworkAudit`. Each one that carried `Authorization: Bearer` must
   pass `isAllowedBearerRequest`. Web storage must hold no OIDC token.
8. **Clean-up.** `afterAll` runs `restore-delivery`, which ends every fixture order through the real use cases and
   frees the agent. It runs even after a failure.

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `talabat-web/playwright.delivery.config.ts` | New. A separate config (`testDir: ./e2e-delivery`) with two projects: `support` (browserless) and `chromium` (live). It asserts the loopback topology. | The Customer config's `testDir: ./e2e` must never pick up Delivery specs. A second project lets CI run the helper tests without a browser or backend. |
| `e2e-delivery/support/topology.ts` | New. Fixed origins: SPA :4300, Identity :7237, Delivery API :7225, `/api/agent`, `talabat-delivery-spa`. | One source for every helper and spec. These match the backend `launch.json`. |
| `e2e-delivery/support/bearer-boundary.ts` | New. `isAllowedBearerRequest` (exact origin and path boundary), plus `assertDeliveryBearerBoundary`, which also fails when no request carried a token. | The audit is only as strict as this predicate, so it is a pure function with its own tests (#70). |
| `e2e-delivery/support/provisioner.ts` | New. Runs `prepare`, `prepare-delivery`, `advance-order` and `restore-delivery` with `dotnet run` on the Identity project. Parses the versioned stdout and checks credentials and the SPA config. | It mirrors `e2e/support/test-data.ts` and reuses its `resolveProvisionerContract` and `BlockedPreflightError`. The Customer helper's operations and topology are Customer-only. |
| `e2e-delivery/support/agent-session.ts` | New. Sign-in through the Identity login, and moves through the bottom navigation. | Tokens live in memory only (constitution), so navigation has to stay inside the app. |
| `e2e-delivery/support/*.test.ts` | New. 28 browserless tests: the bearer boundary, provisioner output drift, secrets never printed, the SPA config. | The `support` project. CI runs them on every push. |
| `e2e-delivery/preflight.spec.ts` | New. Checks credentials, the provisioner host, the :4300 config, Identity discovery and Delivery API `/health`. | Stops a run early with a named cause, before any fixture changes. |
| `e2e-delivery/delivery-lifecycle.spec.ts` | New. Scenarios #67, #68, #69 and the failed-reason check, run serially. Each one ends with the #70 audit. | This is the gate suite itself (D20). |
| `projects/delivery/.../queue/queue.page.ts` (+ spec) | Each queue `li` gets `[attr.data-delivery-id]`. | The history list already has the same hook. The suite needs it because both fixtures share one restaurant. It is display only. |
| `tools/frontend-ci.test.mjs` | New. A `node --test` check of the workflow: it is renamed, all stages are present, and live E2E runs on `workflow_dispatch` only. | Catalogue #71. It runs inside `test:build-tools`, which CI already runs. |
| `.github/workflows/frontend-ci.yml` | Renamed from `customer-ci.yml`. Adds the Delivery E2E support stage, and the live job adds the Delivery probes, preflight and suite. The `schedule` gate is removed. | D21. |
| `talabat-web/package.json` | Adds `test:e2e-delivery-support`, `e2e:delivery:preflight`, `e2e:delivery`, and the workflow test inside `test:build-tools`. | One command per stage, matching the workflow. |
| `talabat-web/docs/customer-release-runbook.md` | Adds a "Delivery Agent E2E suite" section, and the CI section is renamed. | The ticket asks for a runbook note on running the suite. |

## 4. Tricky concepts and decisions

- **Seeing red on behaviour that already exists.** T3–T7 built the screens, so most E2E assertions cannot be
  "unimplemented". The suite still went red for a real reason: live sign-in exposed the missing role claim. The pure
  helpers and the workflow check were written red first, as missing modules and a missing workflow.
- **An audit that cannot pass vacuously.** If the audit only checked "no leaked token", a scenario that never
  authenticated would pass it. `assertDeliveryBearerBoundary` also requires at least one request with a bearer token.
- **Path boundary, not prefix.** `/api/agentx` and `/api/agents/1` share the `/api/agent` prefix but sit outside the
  boundary. The predicate accepts `/api/agent` itself or `/api/agent/…` only, on the exact scheme, host and port.
- **Serial scenarios and healing.** An agent holds one active delivery, so the scenarios run in a fixed order with
  `mode: 'serial'`. #67 consumes `notReady`, and #68 leaves `readyForPickup` back in the queue. So #69 calls
  `prepare-delivery` again and expects `healed: true`. That checks the backend's self-healing (backend design 012) and
  gives #69 pristine orders.
- **No reload for the kitchen change.** The pickup gate must open through the 10 s active-delivery poll. The
  assertion waits up to 30 s and never reloads. A reload would also lose the in-memory session.
- **Provisioner builds versus running hosts.** `dotnet run` on the Identity project rebuilds it. If another host's
  build refreshed the shared assemblies after Identity started, that build cannot overwrite the running host's files,
  and the provisioner exits 1. The runbook gives the order: start the Delivery API, then Identity. The helper reports
  the provisioner's safe `[code]` from stderr and never the output itself.
- **Secrets.** The password goes only to the child process's environment. Error messages name missing variables but
  never contain values; a unit test checks this.
- **Trade-off not taken.** The obvious frontend fixes for the role gap (`loadUserInfo`, or reading the access token)
  were rejected. The first sends the token to Identity's userinfo endpoint, outside the agreed boundary. The second
  treats the access token as readable by the client.

## 5. Commit trail

| Commit | Kind | What it proves |
|---|---|---|
| `e1e901d` | red | The queue cards have no `data-delivery-id` (`[null, null]`). |
| `eb8e72e` | green | Each card carries its delivery id. |
| `a3cf1eb` | red | The support tests fail because the helper modules are missing. Adds the config and topology. |
| `51443d4` | green | 28 support tests pass with no backend. |
| `f8782d6` | red | The workflow test fails because `frontend-ci.yml` is missing. |
| `1bb52c5` | green | The workflow is renamed and extended, and the test passes. |
| `0df1150` | red (live) | The live suite: the preflight passes, and #67 fails at sign-in on the missing role claim. |
| `7b11d92` | docs | The runbook section. |
| `115a638` | test | The failed-reason check is enabled after Talabat_API#63 merged. |
| `accef3a` | docs | This walkthrough. |
| `4b6bdb4` | green (live) | After backend B3 (role in the ID token), the run reached the queue notices, which the suite had copied in short form. With the exact copy: 5 passed, 0 failed, 0 skipped. A deliberate break ("Picked up" always enabled) failed #67, and the suite passed again after the revert. |

## 6. Self-check questions

1. Why does the Delivery suite have its own Playwright config instead of a new project in `playwright.config.ts`?
2. Which request would `isAllowedBearerRequest` refuse that a plain `startsWith('https://localhost:7225/api/agent')`
   would allow, and why does that matter?
3. Why must #69 call `prepare-delivery` again, and what does `healed: true` tell you about the state #67 and #68 left?
4. Why did the unit suites of T4 pass while a real agent could not reach `/queue`? Which seam was missing?
5. Why does the suite move with the bottom navigation instead of `page.goto('/history')`?
