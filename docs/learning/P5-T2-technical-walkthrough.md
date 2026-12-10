# P5-T2 — Delivery and Admin contracts, and the generated `api-delivery` client

Ticket: [#31](https://github.com/engakhattab/talabat-frontend/issues/31) · Design:
`specs/007-delivery-agent-app/design.md` (D2, "API contract used", test catalogue T2 #13–#16) · ADR:
`docs/adr/0002-delivery-app-foundations.md` (decision 1) · Backend prerequisite: B1
([Talabat_API#62](https://github.com/engakhattab/Talabat_API/pull/62), `7476a6e`).

## 1. Domain and business intent

The *Delivery Agent Application* talks to the Delivery API (`/api/agent/...`): the applicant profile and application,
the agent's *Availability* (`GET /api/agent/status`, go online, go offline), the pending queue, the active delivery and
its lifecycle commands, history, and location reports. Constitution Principle II says **all HTTP goes through a
generated client that is never hand-edited**, so before any Delivery screen exists (T3+) the frontend needs that client,
built from the contract the backend publishes.

Design decision **D2** / ADR-0002 decision 1: the backend publishes `DeliveryAgentStatus`, `AgentApprovalStatus` and
`VehicleType` as **string enums** (B1 fixed documents that wrongly described them as integers). T2 consumes that
corrected contract. The frontend never re-types an enum by hand, so the only way the Delivery app can branch on
`'Available'` is for the generator to produce it from the contract.

T2 adds no business rule and no screen. Everything stays decided by the backend (Principle I):

| Concern | Who decides | What T2 does |
|---|---|---|
| Which operations exist, their shapes and status codes | Backend contract `delivery-api.json` | Copies it byte-for-byte and generates the client from it |
| Enum names (`Offline/Available/Busy/Suspended`, …) | Backend (B1) | Generates them as string-literal unions; verifies the names |
| Timestamps | Backend (UTC, `date-time`) | Typed as `string` (`string \| null` where nullable); parsing is a display concern for later tickets |
| Admin operations | Backend `admin-api.json` | Copied only. The Admin app is out of scope (Scope Guard), so no client is generated |

## 2. Flow through the app

T2 adds no route, page or store, so no user action changes. What it adds is the bottom of a future flow: a Delivery
page (T4+) will call, say, `AgentStatusApiService.goOnline()` from `@talabat/api-delivery`. The request will go through
the same interceptors as the Customer's (correlation id, bearer token only for the app's protected prefix
`/api/agent`, ProblemDetails), and come back as `Observable<void>` or as a typed transport error. The client gets its
base URL from the app's runtime config through `BASE_PATH`, never a hardcoded URL; wiring that is T3's job.

The flow T2 does add is the contract pipeline: `api:copy → api:generator:build → api:gen:customer →
api:gen:delivery`. After it, `api:verify` proves the committed clients are exactly what the contracts generate.

## 3. File-by-file breakdown

### Contract copy

- `talabat-web/tools/copy-openapi.mjs`: adds `Talabat.Admin.API/openapi/admin-api.json` to the list it byte-copies
  from the backend checkout (default `../../talabat`, or `E2E_BACKEND_ROOT`). A byte copy, not a JSON re-serialise:
  the committed file must be exactly what the backend committed, so a diff in review is a real contract change.
- `talabat-web/tools/copy-openapi.test.mjs`: the fixture backend root now has three documents, and all three must
  arrive.
- `talabat-web/openapi/delivery-api.json` (changed) and `openapi/admin-api.json` (new): the B1 contracts.
  `customer-api.json` is byte-identical, which is why the Customer client does not move.

### Generator (`tools/api-generator.mjs`)

Before: module constants pointed at `projects/api-customer/src` and `customer.config.json`, and the only command was
`generate-customer`. Now:

- `clientTarget(name, root)` turns a client name into `{ name, projectRoot, sourceRoot, config }` for the known clients
  (`customer`, `delivery`) and throws on anything else. The workspace root is a parameter so tests can point it at a
  temporary folder.
- `cleanGeneratedSource(target, directory)` deletes **only** `target.sourceRoot`. Any other path (the other client, the
  workspace, the project folder, a `..` path that resolves elsewhere) and a symlink are refused before anything is
  removed. Regeneration starts from an empty `src/`, so a removed contract model leaves no stale file behind; this
  guard is what makes that safe with two clients side by side.
- `generateClient(name, outputDirectory?)`: with no output it cleans and regenerates the committed client; with an
  output (what `api:verify` uses) it writes into that temporary folder and cleans nothing.
- CLI: `node tools/api-generator.mjs generate <client>` / `clean <client>`.

### Verifier (`tools/verify-generated-api.mjs`)

- `clientExpectations` holds, per client, the contract file, the required generator settings, the operation count, the
  tag list, the model-domain counts and the shared models. The Customer values are the old literals, moved, not changed.
- `runStructuralChecks(name)` checks the committed client against its contract and returns a summary (services,
  operations, models, domain counts) that tests assert on. For a client generated with `stringEnums: false` it also
  checks every contract enum is exactly `export type X = 'A' | 'B' …;` and not a TS `enum`.
- `api:verify` with no argument verifies **every** client: structural checks, then a regeneration into a temp folder
  that must match the committed source byte-for-byte (zero drift). `npm run api:verify -- delivery` checks one.
  CI already runs `npm run api:verify`, so the Delivery client is verified in CI without a workflow change.
- `tools/api-generator.test.mjs` and `tools/verify-generated-api.test.mjs`: the T2 tests (section 5).

### Delivery client configuration and library

- `talabat-web/openapi/delivery.config.json`: same generator, templates and settings as the Customer config except
  `npmName: @talabat/api-delivery`, the input/output paths and **`stringEnums: false`** (section 4).
- `talabat-web/projects/api-delivery/{README.md, ng-package.json, package.json, tsconfig.lib*.json}`: hand-written
  library scaffolding *outside* `src/`, so the clean step never touches it.
- `talabat-web/angular.json`: an `api-delivery` ng-packagr library project. `talabat-web/tsconfig.json`: the
  `@talabat/api-delivery` path alias and project reference. `talabat-web/package.json`: `api:gen:delivery`;
  `api:gen` now regenerates both clients.
- `talabat-web/projects/api-delivery/src/**` (**generated, never edit**): four services by operation tag
  (`applicant-profile`, `deliveries`, `agent-location`, `agent-status`) and 17 contract models in five domains
  (`applicant-profile` 5, `deliveries` 8, `agent-location` 1, `agent-status` 1, `shared` 2: `DeliveryAgentStatus` and
  `ProblemDetails`, used by several tags). The generator also emits three inline aliases for `oneOf` + `nullable`
  properties, for example `DeliveryApplicantProfileResponseVehicleType = VehicleType`.

Dependency direction is unchanged: `api-delivery` imports only Angular and RxJS. The Delivery app (T3+) will depend on
it; no `core-*` or `shared-*` library may.

## 4. Tricky concepts and decisions

- **String unions, not TS enums, for Delivery.** With the Customer's `stringEnums: true`, the template emits
  `export enum CustomerOrderStatus { Placed = 'Placed', … }`. A TS string enum is nominal: the literal `'Available'` is
  not assignable to it, so a test fixture or a template comparison must import the enum. Catalogue 15 and ADR-0002 ask
  for string-literal unions, so Delivery uses `stringEnums: false` and gets
  `export type DeliveryAgentStatus = 'Offline' | 'Available' | 'Busy' | 'Suspended'` plus a same-named value const.
  The Customer setting is untouched: flipping it would regenerate the Customer client and re-type its features, which
  is not this ticket.
- **`null` in a contract enum.** The backend lists `null` in `DeliveryAgentStatus` and `VehicleType` because some
  properties holding them are nullable. The generator drops it from the union and puts `| null` on the property
  (`vehicleType: … | null`). The verifier compares against the non-null names for that reason.
- **Timestamps stay `string`.** OpenAPI `date-time` is a JSON string; the client does no parsing. The values are UTC
  since B1; formatting for display belongs to the app (`shared-util` date formatting), not to the client.
- **The 204 operations are `Observable<void>`.** `GoOnline`, `GoOffline` and `UpdateLocation` return no body. A body
  type there would let a feature read fields that never arrive.
- **Expected values are approved, not derived.** The verifier still derives the domain of each model from the contract,
  but it compares the result with literal counts. If a contract change moves a model, the check fails and the change is
  reviewed, rather than drifting silently.
- **Windows line endings (not a code change).** On a fresh Windows checkout with `core.autocrlf=true`, the committed
  `.openapi-generator-ignore` lands as CRLF while the generator writes LF, so a local `api:verify` can report one
  CHANGED file. CI (Linux) and the index are LF. Restoring the LF bytes (`git show HEAD:<path> > <path>`) clears it.
- **Running `api:copy` from a worktree.** The default backend root is `../../talabat` relative to `talabat-web`. In a
  `.claude/worktrees/...` checkout that resolves to the wrong place, so set `E2E_BACKEND_ROOT` to the backend checkout.

## 5. Commit trail

| Commit | Kind | What it proves |
|---|---|---|
| `test(tools): specify that api:copy also copies the Admin contract` | red | The Admin document is required; fails with ENOENT |
| `feat(tools): copy the Admin OpenAPI contract with api:copy` | green | All three contracts are copied |
| `test(tools): specify per-client generator targets and a scoped clean guard` | red | Catalogue 13; fails because there is no `clientTarget` yet |
| `feat(tools): generate a named client and clean only its source folder` | green | Clean touches only the selected `src/`; Customer regenerates with zero drift |
| `test(tools): specify Delivery and Customer client verification` | red | Catalogue 14–16; fails because there is no `runStructuralChecks` and no client |
| `feat(tools): verify each generated client and register api-delivery` | green (tooling) | Per-client expectations; the library is registered |
| `build(api): copy the B1 Delivery and Admin contracts and generate api-delivery` | contract + generated | Output of `api:gen` only, in its own commit (constitution); all T2 tests pass, `api:verify` zero drift for both |
| `docs(learning): add the Phase 5 T2 walkthrough` | docs | This file |

## 6. Self-check questions

1. Why does `cleanGeneratedSource` compare the *resolved* directory with `target.sourceRoot` instead of checking that
   the path contains `api-delivery`?
2. What would break in a Delivery feature test if `delivery.config.json` used `stringEnums: true`?
3. `api:verify` regenerates into a temporary folder. Why is that a stronger check than the structural checks alone,
   and what does it miss?
4. Where does `| null` on `vehicleType` come from, given that the `VehicleType` union itself has no `null`?
5. Why is the Admin contract copied when no Admin client is generated?
