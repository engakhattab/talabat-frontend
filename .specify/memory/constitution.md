<!--
Sync Impact Report:
- Version change: v3.0.0 -> v3.1.0 (MINOR: the Scope Guard brings the `owner` application into scope; no principle is
  redefined, relaxed or removed)
- Last Amended: 2026-12-28
- Decision records: docs/adr/0004-owner-app-foundations.md; specs/009-restaurant-owner-app/design.md
- Modified sections:
  * Scope Guard: `owner` and restaurant-owner workflows move into scope. The Admin application stays out.
  * Principle VIII: the 56px touch target also covers `owner`.
  * Decided Standards / Workspace Structure: the Angular CLI stays; the number of applications no longer triggers Nx.
  * Decided Standards / Applications: `owner` on port 4500.
- Removed: nothing
- Follow-ups: CLAUDE.md's workspace table and commands gain `owner` in Phase 7 ticket T2, when the app exists.

Previous amendment, v2.1.0 -> v3.0.0 (MAJOR, 2026-12-23):
- Reason: MAJOR (Principle VIII allowed one design document and now names two, and the action
  colour is no longer the same in every app)
- Ratification: 2026-08-01
- Last Amended: 2026-12-23
- Decision record: docs/adr/0003-adopt-otlob.md
- Modified principles:
  * Principle VIII: the UI's source of truth is the Otlob design report (what a screen looks like) together with
    talabat-web/DESIGN.md (the values and rules for code). Accessibility, responsiveness, touch-target and
    logical-property rules are unchanged.
- Modified sections:
  * Decided Standards / Design System: Otlob replaces direction A. The action colour is hibiscus in Customer and plum in
    the work apps.
  * Scope Guard: a design board never brings a feature into scope.
- Added sections:
  * Decided Standards / Product Name: users see "Otlob"; code keeps "Talabat".
- Removed: nothing
- Follow-ups: the code still holds direction A until Phase 6b (tickets T2 to T7); talabat-web/DESIGN.md section 11 covers
  the time in between. The Scope Guard itself is unchanged: Phase 7 still needs its own amendment for the Owner app.

Previous amendment, v2.0.0 -> v2.1.0 (MINOR: the Scope Guard brings the `delivery` application into scope and a glossary
  standard is added; no principle is redefined, relaxed or removed)
- Amended: 2026-12-10
- Decision records: docs/adr/0002-delivery-app-foundations.md; specs/007-delivery-agent-app/design.md D2, D5, D6, D10
  and D11
- Modified principles: none
- Modified sections:
  * Scope Guard: `delivery` moves from Deferred Work to In Scope. Both deferral conditions are met: the `customer`
    application is complete (Phase 3 closed milestone M1), and the backend approves Delivery Agent Applications (Admin
    API `POST /api/delivery-agent-applications/{userId}/approve`, with reject, suspend and reactivate). The Admin and
    Restaurant Owner applications stay out of scope.
  * Decided Standards / Design System: names the Delivery operations skin (`talabat-web/DESIGN.md` section 8.1, written
    by Phase 5 ticket T3) and keeps hibiscus as the only action colour (ADR-0002).
- Added sections:
  * Decided Standards / Domain Glossary: the backend `CONTEXT.md` is the single glossary for both repositories.
- Removed: nothing
- Follow-ups: CLAUDE.md still names v2.0.0, a root glossary file and `delivery` as deferred; the Phase 5 orchestrator
  updates it. `DESIGN.md` section 8.1 does not exist until Phase 5 ticket T3 writes it.

Previous amendment, v1.1.0 -> v2.0.0 (MAJOR, 2026-12-03):
- Decision records: docs/adr/0001-replace-fooddash-with-direction-a.md; specs/006-customer-order-tracking/design.md D1-D3 and D5
- Modified principles:
  * Principle VIII: "FoodDash Design System, Accessibility & UI Boundaries" -> "Design System, Accessibility & UI Boundaries".
    Tokens and fonts move out of the constitution; talabat-web/DESIGN.md (direction A, written by Phase 3 ticket T3) is the
    single design reference. Accessibility, responsiveness, touch-target and logical-property rules are unchanged.
  * Principle X: "exactly one commit per phase" removed; Git discipline follows ROADMAP.md working rule 5 (integration
    branch, one branch and PR per ticket, one final PR into master); every PR merges with a merge commit, never squash.
    Kept: clean baseline, contract regeneration in its own commit, Conventional Commits, tests never weakened.
- Modified sections:
  * Decided Standards / Design System: this amendment removes fooddash-DESIGN.md; fooddash-DESIGN.md and
    genesis-DESIGN.md are deleted from the repository (git keeps their history).
  * Quality Gate 5: phase exit criteria come from ROADMAP.md (backend repository), not talabat-angular-plan-v2.md.
- Added sections:
  * Quality Gate 6: a learning walkthrough per ticket (docs/learning/README.md).
- Removed: the FoodDash design system (fooddash-DESIGN.md) and the parked genesis-DESIGN.md; no constitution section removed
- Follow-ups: talabat-web/DESIGN.md does not exist until Phase 3 ticket T3 writes it; until then the existing tokens in
  styles.css stay as they are and no new visual direction is introduced.
-->

# Talabat_Web Constitution

## Core Principles

### I. Authoritative Backend & Data Ownership
Business rules, domain invariants, pricing calculations, cart/order totals, customer profile states, and authorization permissions live strictly on the backend. The frontend MUST NOT re-implement, duplicate, or approximate domain calculations. Client-side validation is a UX affordance only and never substitutes for server enforcement. Order totals and cart line totals MUST NOT be computed client-side and treated as authoritative. Cart items stored in frontend memory carry no authoritative price; displayed prices MUST come directly from current catalog server data.

### II. Generated API Boundary & Client Isolation
All HTTP communication MUST go through TypeScript services generated from the backend's committed OpenAPI specifications (`openapi/*.json`). Generated libraries under `projects/api-*/` are read-only build artifacts: developers and AI agents MUST NEVER hand-edit, reorganize, or manually copy files inside them. API base URLs MUST be supplied dynamically from runtime configuration (`APP_CONFIG`), never hardcoded. Backend contract changes MUST be executed on the backend first, regenerated via npm scripts (`npm run api:gen`), reviewed independently, and committed in a dedicated contract commit separate from feature implementations.

### III. Strict One-Way Dependency Hierarchy
Dependency direction MUST strictly adhere to the workspace hierarchy: `apps → features → core-* → api-* → nothing`, with `shared-*` available to applications and features. Core infrastructure libraries (`core-config`, `core-auth`, `core-http`) MUST remain strictly domain-neutral and independently buildable. Customer-domain state belongs inside the customer application (`projects/customer/src/app/features/...`) unless cross-application reuse is explicitly demonstrated. Shared UI (`projects/shared-ui`) MUST remain domain-free (accepting inputs and emitting outputs without injecting domain services or importing domain DTOs). Features MUST NOT import from other features. Generated API libraries (`projects/api-*`) MUST depend on nothing in the frontend repository.

### IV. Vertical Feature Slices & Routing
Features are structured as self-contained vertical slices (folders) owning their routes, components, and state stores within an application. Promoting feature code to a shared library is prohibited unless a second application genuinely requires it. The frontend MUST NOT mirror backend Clean Architecture layer names (`domain/`, `application/`, `infrastructure/`); the architectural unit in Angular is the library or feature folder. Every feature route MUST be lazy-loaded (`loadChildren`). Guard execution order MUST ALWAYS execute the authentication guard (`authGuard`) before the profile guard (`profileGuard`). Public catalog routes MUST remain accessible without authentication. Guards MUST return `UrlTree` redirection targets to prevent navigation loops. Callback (`/signin-callback`), onboarding (`/onboarding`), not-found (`**`), and failure routes MUST remain explicitly handled.

### V. Angular 22 Platform & State Standards
All application and library code MUST strictly adhere to modern Angular v22 standards:
- **Architecture**: Standalone components (`imports: [...]`), Zoneless execution (`provideZonelessChangeDetection()`), and modern control flow syntax (`@if`, `@for`, `@switch`, `@defer`).
- **Reactivity & DI**: Signal-based reactive state (`signal()`, `computed()`, `linkedSignal()`), server resources (`resource()`, `httpResource()`), signal inputs/outputs (`input()`, `input.required()`, `output()`), and function injection (`inject()`).
- **Forms**: Signal Forms (`@angular/forms/signals`) for all application form state.
- **Strictly Prohibited**: `NgModule`, legacy structural directives (`*ngIf`, `*ngFor`), decorator `@Input()`/`@Output()`, constructor parameter injection, `FormBuilder`/`ReactiveFormsModule`/`ControlValueAccessor`, `BehaviorSubject`/RxJS for component-local state, `zone.js`, Karma, and Jasmine.

### VI. Authentication & Security Boundary
Authentication MUST use Authorization Code Flow with PKCE via `Talabat.Identity` (port `:7237`). The SPA MUST NOT contain application-owned login, registration, consent, or logout forms or UI views. Access and refresh tokens MUST NOT be stored in `localStorage`, `sessionStorage`, cookies, or any persistent browser storage (in-memory storage only). Bearer tokens MUST be attached by an HTTP interceptor matching the configured API base URL by exact prefix match — substring matching is strictly prohibited to prevent token leakage to external origins. Frontend route guards and UI state checks MUST NEVER replace backend authorization enforcement. Return URLs (`redirect_uri`) and OAuth state parameters MUST remain strictly validated against open redirect vulnerabilities.

### VII. HTTP & Error Handling Infrastructure
Feature code MUST NEVER inject `HttpClient` directly; all data access MUST pass through generated `api-*` services. The core HTTP pipeline (`correlationIdInterceptor`, `authInterceptor`, `problemDetailsInterceptor`) MUST remain intact. All backend errors (RFC 9457 `ProblemDetails`) are mapped by `problemDetailsInterceptor` using root `errorCode` into typed application errors (`AppError`, `AppErrorCode`). Features MUST react to typed `AppErrorCode` values rather than raw status codes or backend message strings. Every server-driven view MUST explicitly implement loading, error, empty/not-found, and populated presentation states.

### VIII. Design System, Accessibility & UI Boundaries
The source of truth for the UI has two parts. The **Otlob design report** (`docs/design/otlob-design-report-2026-12.md`, with its boards) defines what each screen looks like and what each state means. **`talabat-web/DESIGN.md`** defines the values and rules for code: colors, type, spacing, radius, elevation, components, and do/don't rules, expressed as Tailwind CSS v4 CSS-first tokens (`@theme` in `styles.css`). Where they differ, `DESIGN.md` wins on values and accessibility, the board wins on layout and content, and the same PR MUST fix the other one. No other design document may be followed. A board MUST NOT be read as a feature list: the Scope Guard, `ROADMAP.md` and the API contract decide what may be built, and a part without an API is left out, never faked. Tokens and fonts are deliberately not listed in this constitution: changing them is a change to `DESIGN.md`, not an amendment. Angular CDK (`@angular/cdk/dialog`, `@angular/cdk/overlay`) supplies behavioral primitives; Angular Material is strictly prohibited due to Material 3 design token conflicts. All UI components MUST enforce:
- **Semantic Structure**: Semantic HTML tags (`<main>`, `<header>`, `<section>`, `<label>`, `<button>`).
- **Accessibility**: Visible focus indicators (`:focus-visible` using `--tal-focus-ring`), keyboard navigation, screen reader support (`.tal-visually-hidden`), reduced-motion support (`prefers-reduced-motion`), and accessible form error linking (`aria-invalid`, `aria-describedby`).
- **Responsive Layouts**: Customer UI MUST remain fully responsive at 320px, 768px, and 1280px viewports and fully usable at 200% browser zoom without layout breaking or text truncation.
- **Touch Targets**: Minimum touch target height MUST measure at least 42px for the `customer` application and 56px for the `delivery` and `owner` applications.
- **RTL & Logical Properties**: CSS logical properties MUST be used exclusively (`ps-*`, `pe-*`, `ms-*`, `me-*`). Physical directional properties (`pl-*`, `pr-*`, `ml-*`, `mr-*`) are strictly prohibited.

### IX. Automated Testing & Verification Gates
Automated unit/integration tests are mandatory for route guards, feature stores, error interceptor mapping, Signal Forms, routing behavior, and presentational components with custom logic. Tests MUST execute using the workspace Vitest configuration (`@angular/build:unit-test`). Mocks and unit test doubles do NOT substitute for live API contract or OIDC authentication verification. Every implementation phase requires: affected unit tests passing, production build passing (`ng build`), and documented manual acceptance evidence. Developers and AI agents MUST NOT weaken, skip, or delete test assertions to make a phase pass.

### X. Phase & Git Discipline
Developers and AI agents MUST implement only the single active phase. Starting subsequent phases automatically without user prompt is strictly forbidden. Every phase and ticket MUST begin from a clean, committed Git working baseline (`git status --short` clean). Branches and pull requests MUST follow working rule 5 of `ROADMAP.md` (backend repository `engakhattab/Talabat_API`): a multi-ticket phase uses an integration branch `feature/phase-<n>-<slug>` off `master`, each ticket gets its own branch and PR into it, and one final PR goes into `master` when the phase gate passes. Every PR MUST merge with a merge commit, never squash, so the failing-test (red) commits stay visible. Commits MUST follow Conventional Commits. Generated API contract updates MUST be committed separately from feature application code. Tests MUST NOT be weakened, skipped, or deleted to pass a gate. Failing quality gates MUST be reported and resolved rather than bypassed or ignored.

## Decided Standards

- **Workspace Structure**: Single Angular CLI workspace. The number of applications is not by itself a reason to move to Nx (ADR-0004); a move needs its own amendment.
- **Applications**: `customer` application on port 4200 (responsive web), `delivery` application on port 4300 (mobile-first layout, no desktop breakpoints), and `owner` application on port 4500 (a tablet beside the stove first, and also phone and desktop widths).
- **Styling Framework**: Tailwind CSS v4 with CSS-first `@theme`, alongside Angular CDK for behavioral primitives (`Overlay`, `Dialog`, `A11yModule`, `BidiModule`). **Angular Material MUST NOT be installed**.
- **Design System**: Otlob (see `docs/adr/0003-adopt-otlob.md`) governs every application and the `Talabat.Identity` pages, through the design report and `talabat-web/DESIGN.md` (Principle VIII). The palette, fonts and order ring are the same in every application; app-specific skins live inside `DESIGN.md` section 8, not in separate files. The action colour is hibiscus in `customer` and plum in the work applications (Delivery, Restaurant Owner, Admin), where hibiscus only means late, stuck, an error or a destructive action. The Delivery skin (section 8.1) keeps 56px minimum touch targets and a 64px primary lifecycle action. FoodDash, Genesis and direction A are retired and MUST NOT be revived without a formal amendment.
- **Product Name**: Users see "Otlob". Repositories, namespaces, packages and Identity client ids keep "Talabat".
- **Domain Glossary**: The backend's `CONTEXT.md` (`D:\link-dev\talabat\CONTEXT.md`; [on GitHub](https://github.com/engakhattab/Talabat_API/blob/main/CONTEXT.md)) is the single glossary for both repositories. This repository keeps no glossary file of its own; new domain terms are added to `CONTEXT.md`.
- **State Management**: Signals and services. Higher-level state management libraries (NgRx, SignalStore, Akita) MUST NOT be introduced without a formal constitution amendment.
- **Error Handling Contract**: All API errors conform to RFC 9457 `ProblemDetails` with `errorCode` at the root. A single interceptor maps them to typed application errors; features branch on typed codes.
- **Customer Profile Gate**: A `GET /api/me/profile` returning 404 is the single authoritative signal that no customer profile exists. Secondary 409 responses from `api/me/*` endpoints are handled defensively by the interceptor.
- **File & Symbol Naming**: Filenames MUST follow `*.page.ts`, `*.component.ts`, `*.store.ts`, `*.guard.ts`, `*.interceptor.ts`, `*.pipe.ts`. One public symbol per file. Barrel files (`index.ts`) are restricted to library roots only.
- **Strict Typing**: `any` and non-null assertions on API data are strictly prohibited. TypeScript strict mode is enabled.

## Scope Guard

- **Out of Scope**: Payments, notifications, coupons, reviews, admin dashboards, real-time tracking / SignalR, maps and live geolocation, search and recommendations, internationalization / translation, server-side rendering (SSR), PWA / offline support, dark mode, and native mobile applications.
- **In Scope**: The `customer` application; from amendment 3.1.0, the `owner` application (the Restaurant Owner app, Phase 7), limited to what the Owner API of Phase 6 supports; and, from amendment 2.1.0, the `delivery` application (the Delivery Agent app, Phase 5). The `delivery` application was deferred until two conditions held, and both now do: the `customer` application is complete (Phase 3 closed milestone M1), and the backend approves Delivery Agent Applications through the Admin API (approve, reject, suspend, reactivate).
- **Still Out of Scope**: The Admin application (admin dashboards, listed above). Starting it requires a further amendment.
- **Design Boards**: The Otlob boards also show later features (for example search, maps and payments). A board MUST NOT bring a feature into scope; the "Design coverage" table in `ROADMAP.md` names the phase that builds each part, and that phase amends this section first.

## Quality Gates

1. The workspace MUST build cleanly without errors (`ng build`), and all unit tests MUST pass before any implementation phase is declared complete.
2. Generated API clients MUST be regenerated and committed whenever backend contracts change, using dedicated commits separate from feature code.
3. Every feature route MUST be lazy-loaded. Build bundle budgets MUST fail the build if exceeded.
4. Test priority order: Route guards → Error mapping → Stores → Components with business/display logic → End-to-End happy path.
5. Each phase MUST meet the exit criteria in `ROADMAP.md` (backend repository) and in its accepted design before the next phase begins.
6. A ticket (or any other code, test, contract, or configuration change) is not done without its learning walkthrough, named, written, and committed as `docs/learning/README.md` defines (for a ticket: `docs/learning/T<n>-technical-walkthrough.md`) and linked in the PR body.

## Governance & Compliance Verification

- **Amendment Policy**: Proposed amendments to this constitution require a written decision record documenting the change, technical rationale, rejected alternatives, and impact analysis.
- **Versioning Policy**: Semantic versioning rules govern constitution revisions:
  - **MAJOR (`X.0.0`)**: Redefined, relaxed, or removed principles or core architecture constraints.
  - **MINOR (`1.X.0`)**: Addition of new principles, structural standards, or significantly expanded governance rules.
  - **PATCH (`1.0.X`)**: Clarifications, formatting refinements, and non-semantic corrections.
- **Compliance Enforcement**: Every feature specification (`spec.md`), implementation plan (`plan.md`), task list (`tasks.md`), code implementation, and convergence review (`/speckit-converge`) MUST explicitly demonstrate compliance with this constitution.
- **MUST vs RECOMMENDATION**:
  - Requirements designated as **MUST** or **MUST NOT** represent strict, non-negotiable architectural gates. Any violation blocks phase completion.
  - Guidance designated as **SHOULD** or **RECOMMENDED** represents established best practices; any deviation requires explicit written justification in design artifacts.
- **AI Decision Priority**: When an AI coding agent encounters a conflict between this constitution and external tutorials, web examples, or LLM training data, this constitution MUST prevail. Conflicts MUST be reported to the user immediately.

---

**Version**: 3.1.0 | **Ratified**: 2026-08-01 | **Last Amended**: 2026-12-28
