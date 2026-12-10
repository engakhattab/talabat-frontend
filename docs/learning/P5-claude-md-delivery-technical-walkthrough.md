# P5: `CLAUDE.md` describes the Delivery app and its client

This is a docs-only change, so the walkthrough is short.

## 1. Domain and business intent

The first Phase 5 tickets changed the workspace that `CLAUDE.md` describes. Every agent reads `CLAUDE.md` first, and
ticket sessions may not edit it; the orchestrator owns it. The tickets were:

- T1 ([#41](https://github.com/engakhattab/talabat-frontend/pull/41)) made `core-config`, `core-auth`, `core-http`
  and the shared-ui styles app-neutral;
- T2 ([#42](https://github.com/engakhattab/talabat-frontend/pull/42)) generated `@talabat/api-delivery` and copied
  the Admin contract;
- T3 ([#43](https://github.com/engakhattab/talabat-frontend/pull/43)) created the `delivery` app on port 4300, with
  its own production build and bundle audit in CI.

Left alone, `CLAUDE.md` would still tell T4–T8 agents three things that are no longer true:

- that only the Customer app and client exist;
- that the bearer token matches `/api/me` only;
- that `core-http` owns the typed `AppErrorCode`.

The backend is still authoritative. Nothing here changes a rule, only the description of where each piece now lives.

## 3. File-by-file breakdown

- **`CLAUDE.md`** (modified):
  - **Intro:** both apps exist now.
  - **Workspace table:**
    - adds `delivery` (port 4300) and `api-delivery`;
    - `core-config` is described as app-neutral config with app-owned poll keys;
    - `core-http` is described as producing an app-neutral transport error that each app maps to its own error type.
  - **App layout:** the layout line is generic (`projects/<app>/...`), and it says the Customer's `AppError` /
    `AppErrorCode` live in the Customer app's `core/errors`.
  - **Auth rule:** the bearer token matches the app's own protected prefix: Customer `/api/me`, Delivery `/api/agent`.
  - **Commands:**
    - adds `ng test delivery` and `build:delivery:production`;
    - adds `test:build-tools`;
    - says `api:gen` copies three contracts and generates two clients, and that the Delivery client uses
      string-literal unions;
    - says the bundle audit is `verify-app-bundle.mjs <app>`.
  - **CI:** the line now lists the Delivery stages.
  - **Gotchas:**
    - adds the Delivery dev server URL, Identity client and API origin;
    - adds the Windows CRLF note on `api:verify` drift in `.openapi-generator-ignore`.
- **`docs/learning/P5-claude-md-delivery-technical-walkthrough.md`** (new): this walkthrough.
