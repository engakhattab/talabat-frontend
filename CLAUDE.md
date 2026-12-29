# Talabat frontend — project context

Angular 22 SPAs for a Talabat-style food-delivery platform. Three apps exist: **Customer**, **Delivery Agent**
(Phase 5) and **Restaurant Owner** (Phase 7).

- This repo: `D:\link-dev\talabat-frontend` → `github.com/engakhattab/talabat-frontend`, default branch `master`.
  The Angular CLI workspace lives in `talabat-web/` (run npm/ng commands there).
- Backend (system of record for every rule and contract): `D:\link-dev\talabat` →
  `github.com/engakhattab/Talabat_API` (`main`). Its `CLAUDE.md` and `PROJECT_STATUS_REPORT.md` describe the APIs.
- Governing rules: `.specify/memory/constitution.md` (v3.1.0). It wins over tutorials or general Angular habits;
  report conflicts to the user instead of working around them.

## Workspace (`talabat-web/angular.json`)

| Project | Path alias | Purpose |
|---|---|---|
| `customer` (app, port 4200) | — | Customer SPA: market, menu, onboarding, profile/addresses, tray (cart and checkout on one page), orders |
| `delivery` (app, port 4300) | — | Delivery Agent SPA: sign-in + `/application` states, Availability, queue + claim, active delivery lifecycle, history; Delivery skin (`DESIGN.md` §8.1) |
| `owner` (app, port 4500) | — | Restaurant Owner SPA: sign-in, choosing the kitchen of the device, the shell (rail, or tabs on a phone); orders, menu, history and hours come ticket by ticket; Owner skin (`DESIGN.md` §8.2) |
| `api-customer` | `@talabat/api-customer` | **Generated** client for the Customer API — never hand-edit |
| `api-delivery` | `@talabat/api-delivery` | **Generated** client for the Delivery API — never hand-edit |
| `api-owner` | `@talabat/api-owner` | **Generated** client for the Restaurant Owner API — never hand-edit |
| `core-config` | `@talabat/core-config` | App-neutral runtime config (`APP_CONFIG`) from each app's `public/assets/config.json`; each app owns its poll keys |
| `core-auth` | `@talabat/core-auth` | `oidc-client-ts` Authorization Code + PKCE, in-memory token store, guard, interceptor |
| `core-http` | `@talabat/core-http` | Correlation-ID + ProblemDetails interceptors → app-neutral transport error (backend code as an untrusted string); each app maps it to its own typed error |
| `shared-ui` | `@talabat/shared-ui` | Domain-free primitives (Button, Card, Input, Switch, FixedNumber, OrderRing, StatusChip, Spinner, Empty/ErrorState, DialogService) |
| `shared-util` | `@talabat/shared-util` | Money pipe, date formatting, the poll scheduler |

App layout: `projects/<app>/src/app/{core,layout,ui,features/<feature>}`, with lazy feature routes. The Customer's
`AppError` / `AppErrorCode` live in `projects/customer/src/app/core/errors`; the Delivery app's `DeliveryError` /
`DeliveryErrorCode` live in `projects/delivery/src/app/core/errors`, and the Owner app's `OwnerError` / `OwnerErrorCode` in
`projects/owner/src/app/core/errors`.

## Non-negotiable rules (summary of the constitution)

- **Backend is authoritative**: never compute prices, totals, permissions, or profile state client-side.
- **All HTTP goes through generated `api-*` services**; features never inject `HttpClient`. Base URLs come from runtime
  config, never hardcoded.
- **Dependency direction**: apps → features → `core-*` → `api-*` → nothing; `shared-*` are domain-free; features
  never import other features; `core-*` stay domain-neutral.
- **Angular 22 style**: standalone, zoneless, `@if/@for`, signals (`signal/computed/linkedSignal`, `resource`),
  `input()/output()`, `inject()`, Signal Forms. Prohibited: NgModule, `*ngIf/*ngFor`, `@Input/@Output`, constructor DI,
  Reactive Forms/FormBuilder, BehaviorSubject for local state, zone.js, Karma/Jasmine, Angular Material, NgRx.
- **Auth**: PKCE via `Talabat.Identity` (https://localhost:7237); no app-owned login/register UI; tokens in memory
  only; bearer token attached only for an exact origin + path-boundary match on the app's protected prefix
  (Customer `/api/me`, Delivery `/api/agent`, Owner `/api/owner`).
- **Errors**: features branch on their app's typed code (`AppErrorCode` / `DeliveryErrorCode` / `OwnerErrorCode`, from the ProblemDetails
  root `errorCode`), never on raw
  status or message text. Every server-driven view renders loading, error, empty/not-found, and data states.
- **Routing**: lazy routes; guards return `UrlTree`. Customer: `authGuard` before `profileGuard`; `GET /api/me/profile`
  404 is the single "no profile" signal. Delivery: `authGuard` before `deliveryAccessGuard`, which sends a person
  without the `DeliveryAgent` role (read from the ID token) to `/application`. Owner: `authGuard` before
  `ownerAccessGuard`, which sends a person without the `RestaurantOwner` role or a kitchen to `/no-kitchen`; a 403 on any
  call leads there too. The Owner shell opens a page only when `KitchenStore.chosen()` is known.
- **UI**: Tailwind v4 `@theme` tokens + Angular CDK only; logical CSS properties only (`ps/pe/ms/me`); responsive at
  320/768/1280px and 200% zoom; touch targets ≥ 42px (customer) / 56px (delivery, owner).
- **Design source of truth (Otlob, `docs/adr/0003-adopt-otlob.md`)**, two parts and nothing else:
  - `docs/design/otlob-design-report-2026-12.md` and its boards: what a screen looks like and what a state means. Look at
    the board before you build or change a screen.
  - `talabat-web/DESIGN.md`: the tokens, sizes, components and rules for code.
  - The Customer and Delivery apps follow boards 60–68, the first version; the decisions are in `specs/008-otlob-first-version/design.md`.
  - A board isn't a feature list. `ROADMAP.md`, Design coverage, says which phase builds each part; leave out anything the
    API can't send.
  - Users see "Otlob"; code, packages and client ids stay "Talabat".
- **Naming**: `*.page.ts`, `*.component.ts`, `*.store.ts`, `*.guard.ts`, `*.interceptor.ts`, `*.pipe.ts`; one public
  symbol per file; barrels only at library roots. Strict TS — no `any`, no non-null assertions on API data.
- **Git**: follows `ROADMAP.md` working rule 5: integration branch `feature/phase-<n>-<slug>` off `master`, one branch
  and PR per ticket into it, one final PR into `master` after the phase gate; **merge commits on every PR, never squash**.
  Clean baseline before each ticket; contract/client regeneration in its own commit, separate from features;
  Conventional Commits; never weaken or delete tests to pass a gate.
- **Learning walkthroughs**: every change ships a learning walkthrough; the rule, file name and format are in
  `docs/learning/README.md` (constitution Quality Gate 6).
- **Git attribution (strict, permanent):** Never add Claude, Anthropic, or AI attribution as git commit author or via
  `Co-authored-by` trailer. All commits must strictly use the local git config user and email with zero AI
  co-authorship metadata.

## Commands (from `talabat-web/`)

```bash
npm ci
npx ng test customer --watch=false
npx ng test delivery --watch=false
npx ng test owner --watch=false
npx ng test core-auth --watch=false
npm run build:customer:production
npm run build:delivery:production
npm run build:owner:production
npm run api:gen
npm run api:verify
npm run e2e:preflight
npm run e2e:delivery:preflight
npm run e2e:delivery
npm run e2e:owner:preflight
npm run e2e:owner
```

- Library test targets: `core-config`, `core-auth`, `core-http`, `shared-ui`, `shared-util` (Vitest via
  `@angular/build:unit-test`). `npm run test:openapi-tools` tests the contract tooling;
  `npm run test:build-tools` tests the bundle audit.
- `api:gen` = `api:copy` (byte-copies `customer-api.json`, `delivery-api.json`, `owner-api.json` and `admin-api.json` from
  `../../talabat/src/...`, or `E2E_BACKEND_ROOT`) + builds the custom Maven generator in
  `tools/talabat-openapi-generator` (needs a **JDK**) + generates `projects/api-customer`, `projects/api-delivery` and
  `projects/api-owner` (`api:gen:customer` / `api:gen:delivery` / `api:gen:owner`). `openapi/admin-api.json` is copied but no Admin client is generated.
  The Delivery and Owner clients emit enums as string-literal unions; the Customer client keeps TS string enums.
- `build:<app>:production` also runs `tools/verify-app-bundle.mjs <app>` (bundle audit: no `features/**` code in the
  main bundle; budgets: initial 1MB error). `verify-customer-bundle.mjs` only delegates to it.
- Playwright E2E (`e2e/`) needs the backend running and credentials in `E2E_CUSTOMER_EMAIL` / `E2E_CUSTOMER_PASSWORD`
  (never commit them); endpoints are overridable with `E2E_IDENTITY_ORIGIN`, `E2E_CUSTOMER_API_ORIGIN`, `E2E_SPA_URL`.
  The Delivery suite (`e2e-delivery/`, `playwright.delivery.config.ts`) also needs `E2E_AGENT_PASSWORD`; its browserless
  helper tests run with `npm run test:e2e-delivery-support`. The Owner suite (`e2e-owner/`, `playwright.owner.config.ts`,
  `npm run test:e2e-owner-support`) needs `E2E_OWNER_PASSWORD` and the Customer app too. The runbook for all three is
  `talabat-web/docs/customer-release-runbook.md`.
- CI: `.github/workflows/frontend-ci.yml` (staged unit tests for every library and app, tooling tests, Delivery
  and Owner E2E support tests, client verify, the three prod builds). Its `live-e2e` job runs
  only on manual dispatch and merely probes already-running services — it does not start the backend or SPA.
- GitHub: use `gh` (logged in as `engakhattab`); if Bash cannot find it, use `"/c/Program Files/GitHub CLI/gh.exe"`.
  If its GraphQL calls (`gh pr create`, `gh pr checks`, `gh issue view`) time out from this machine, use the REST API
  through `gh api` instead (for example `gh api repos/<owner>/<repo>/commits/<sha>/check-runs`).

## Local environment gotchas

- Toolchain: Node 24 (`C:\Program Files\nodejs`) and OpenJDK 21 (`C:\Program Files\Microsoft\jdk-21.0.12.101-hotspot`).
  A shell or app started before they were installed may not have them on PATH — prepend those folders if
  `node`/`java` are not found. Never claim frontend changes work without running them.
- The pinned OpenAPI Generator jar (7.11.0) lives in `node_modules`; `tools/api-generator.mjs` re-downloads it
  automatically when missing (e.g. after `npm ci`), so `api:gen`/`api:verify` work on a fresh install.
- npm 11 blocks package install scripts until approved. The five it lists (openapi-generator-cli, @parcel/watcher,
  esbuild, lmdb, msgpackr-extract) are not needed (donation message / prebuilt binaries exist) — leave them blocked.
- Full stack locally: the backend repo's `.claude/launch.json` has `identity`, `customer-api` and `customer-web`
  (this app on http://localhost:4200). The Delivery app runs with `npx ng serve delivery` on http://localhost:4300
  (Identity client `talabat-delivery-spa`, Delivery API https://localhost:7225), and the Owner app with `npx ng serve owner` on
  http://localhost:4500 (`talabat-owner-spa`, Owner API https://localhost:7410). Start the backend hosts one at a time — concurrent `dotnet run` builds can
  lock shared assemblies.
- Repos were copied from another machine: git reports "dubious ownership"; prefix git with `git -c safe.directory=*`.
- `.gitignore` ignores `*.log`, `dist/`, `node_modules/`, Playwright `test-results/` and `playwright-report/`.
- Line endings: the index is LF (`core.autocrlf=true`); never stage with `core.autocrlf=false`. On a Windows checkout
  `api:verify` can report drift only in `api-*/src/.openapi-generator-ignore` (CRLF vs the generator's LF); CI on
  Linux is not affected.

## Backend contract facts the UI depends on

- Checkout 422 is the typed `CheckoutUnavailableResponse` (`unavailableItems`) — the recovery flow parses it.
- Order list `itemCount` is the total quantity; list endpoints clamp `pageSize` to 1..50 and return real `totalCount`.
- `RestaurantSummaryDto.isActive` actually means "open now".
- Order confirmation copy "Order confirmed" / "Cash on Delivery" has no backend counterpart (no order status, no payment model).

## Current status and next work

Current position: see [`ROADMAP.md`](https://github.com/engakhattab/Talabat_API/blob/main/ROADMAP.md) in the backend repository (`D:\link-dev\talabat\ROADMAP.md`) (kept up to date there only). This file carries no phase number.

- The Delivery Agent app is in scope from constitution v2.1.0 (Phase 5). Its plan is
  `specs/007-delivery-agent-app/design.md`, which supersedes `docs/talabat-delivery-frontend-roadmap.md` where they differ (D1).
- The Restaurant Owner app (`owner`, port 4500) is in scope from constitution v3.1.0 (Phase 7). Its plan is
  `specs/009-restaurant-owner-app/design.md`; it follows boards 30–34, 38, 39 and 45.
- A page or state without an approved board is drawn and approved before any code, in every phase.
- The Admin app is out of scope per the constitution's Scope Guard.

## Agent skills

### Issue tracker

Issues live in GitHub Issues for `engakhattab/talabat-frontend` (via `gh`). See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: the glossary is the backend `CONTEXT.md` (`D:\link-dev\talabat\CONTEXT.md`) plus the frontend `docs/adr/`. See
`docs/agents/domain.md`.
