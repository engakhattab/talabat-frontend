# P5-T3: the `delivery` app, its shell and the operations skin

Ticket: [#32](https://github.com/engakhattab/talabat-frontend/issues/32) · Design:
`specs/007-delivery-agent-app/design.md` (D6, D15, D18, D21, D24; test catalogue T3 #17–#22) · ADR:
`docs/adr/0002-delivery-app-foundations.md` (decisions 2 and 3) · Design reference: `talabat-web/DESIGN.md` §8.1 (new).

## 1. Domain and business intent

The **Delivery Agent** is the person who claims a delivery from the queue, picks the order up at the restaurant and
brings it to the customer (backend `CONTEXT.md`). Phase 5 gives the agent their own Angular app, `delivery`, on port
4300, next to the Customer app on 4200. T3 builds the empty, working frame of that app. The agent's screens are only
placeholders. Signing in, the *Availability* control, the queue, the active delivery and history arrive in T4–T7.

What T3 delivers, and which design decision each part fulfils:

| Part | Decision | Who enforces it |
|---|---|---|
| Runtime config: Delivery API `https://localhost:7225`, Identity `https://localhost:7237`, client `talabat-delivery-spa`, scopes `openid profile roles delivery.api offline_access`, `queuePollMs` 20 s, `activeDeliveryPollMs` 10 s | D5, D15 | The config parser in `core-config` (strict keys); Identity decides whether the client exists |
| Bearer token only for `/api/agent/...` on the Delivery API origin | D5 | `core-auth` (exact origin + path boundary), configured by the app |
| A bootstrap failure view instead of a blank page | Catalogue #17 | The UI |
| Routes `/queue`, `/active`, `/history`, not-found; all lazy | D18, constitution Quality Gate 3 | The UI plus the production bundle audit |
| Bottom navigation Queue / Active / History with the current tab marked | D18, user stories 58 and 63 | The UI |
| Operations skin: same tokens, hibiscus the only action colour, 56px targets, 64px primary action, 16px text, handset column | D6, ADR-0002 decision 3 | `DESIGN.md` §8.1 plus source-scan tests |
| CI builds and tests the second app | D21, user story 69 | The workflow |

There is no business rule in T3, so nothing here needs a backend decision. The only server-shaped value is the runtime
config, and even that is just addresses. Whether `talabat-delivery-spa` may sign in on port 4300 is decided by
Identity (checked in the Phase 5 preflight; exercised in T4).

## 2. Flow through the app

T3 has no API call yet, so the flow is the **start-up** and **navigation** path that every later ticket builds on.

1. **`main.ts`** first asks `completeSilentSignInInFrame()` (from `core-auth`) whether this page is the hidden silent
   sign-in iframe. If so, it only hands the result to the parent and never starts Angular. Otherwise it calls
   `bootstrapDelivery()`.
2. **`bootstrapDelivery()`** (`src/bootstrap.ts`) runs `bootstrapApplication(App, appConfig)`. If bootstrap rejects,
   it calls `renderBootstrapFailure()`. The user then sees a heading, a sentence and a **Reload** button, never the
   error text.
3. **`appConfig`** provides zoneless change detection, the router, `provideDeliveryConfig()`, `provideAuth(...)` and
   `HttpClient` with the interceptors `correlationIdInterceptor → authInterceptor → problemDetailsInterceptor`.
4. **`provideDeliveryConfig()`** wraps `provideAppConfig({ pollKeys: DELIVERY_POLL_KEYS, pollIntervals:
   DELIVERY_POLL_INTERVALS })`. An **app initializer** fetches `/assets/config.json` and validates it with
   `parseAppConfig`: exactly the four app-neutral keys plus the two Delivery poll keys, nothing else. A missing,
   malformed or foreign key (for example the Customer's `orderStatusPollMs`) rejects the initializer, and therefore
   the bootstrap, and step 2 shows the failure view. On success, `APP_CONFIG` holds the neutral part, the Delivery poll
   intervals sit behind the Delivery-owned `DELIVERY_POLL_INTERVALS` token, and the generated client's `BASE_PATH`
   becomes `apiBaseUrl`. Every `@talabat/api-delivery` service therefore calls the Delivery API with no hard-coded URL.
5. **`provideAuth`** receives `DELIVERY_AUTH_OPTIONS` (`protectedPathPrefix: '/api/agent'`, `fallbackUrl: '/queue'`).
   From now on any generated Delivery call under `/api/agent/` on the configured origin gets the bearer token, and
   nothing else does. Session restore starts in the background, exactly as in the Customer app.
6. **Routing** (`app.routes.ts`): the eager `DeliveryShellComponent` hosts lazy children. `''` redirects to `queue`;
   `queue`, `active`, `history` and `**` (not-found) are `loadComponent` routes, so each page is its own chunk.
7. **The shell** renders the brand bar, `<main>` with the routed page and `<tal-bottom-nav>`. `RouterLinkActive` adds
   the current-tab class and `ariaCurrentWhenActive="page"` sets `aria-current` on the tab the router says is active.
   Being zoneless, the re-render is triggered by the router's signal-backed state, not by zone.js.

T4 will add the guards (`authGuard`, then the Delivery access guard) on the shell's children and the sign-in callback
route. T5 will make the root redirect depend on the Availability (`Busy` → `/active`).

## 3. File-by-file breakdown

All paths are under `talabat-web/` unless noted.

### Workspace and tooling

- **`angular.json`**: a new `delivery` application project: `@angular/build:application`, `browser:
  projects/delivery/src/main.ts`, assets from `projects/delivery/public`, the global stylesheet, production budgets
  (initial 500 kB warning / 1 MB error, component style 4 kB / 8 kB, the same as the Customer's), the dev server on
  **port 4300** and a Vitest `unit-test` target. It is an *application*, not a library: it is the top of the dependency
  direction (apps → features → `core-*` → `api-*`).
- **`tsconfig.json`**: references to the Delivery app and spec tsconfigs (no new path alias: apps are not imported).
- **`projects/delivery/tsconfig.app.json` / `tsconfig.spec.json`**: the same as the Customer's (strict, Vitest globals
  for specs).
- **`package.json`**: `build:delivery:production` (production build with `--stats-json`, then the audit),
  `verify:delivery-bundle` and `test:build-tools` (the audit's own `node --test` specs).
- **`tools/verify-app-bundle.mjs`** (new): the production bundle audit made app-neutral. `auditBundle({ app,
  statsPath })` finds the main bundle of `projects/<app>/src/main.ts` in the esbuild `stats.json` and fails if any
  `projects/<app>/src/app/features/**` input sits in it. It normalises Windows path separators. As a command it prints
  the initial size and the largest main inputs and exits 1 on failure.
- **`tools/verify-app-bundle.test.mjs`** (new): fixture `stats.json` files. A clean Delivery bundle passes, a feature in
  main fails (Windows separators too), the Customer rule is unchanged, and a missing main bundle throws.
- **`tools/verify-customer-bundle.mjs`**: now one line, `runBundleAudit('customer')`. The script name stays because
  `build:customer:production` and the runbook use it.
- **`.github/workflows/customer-ci.yml`**: three new stages after the Customer ones: build-tools tests, Delivery unit
  tests, and the Delivery production build plus audit. T8 renames the workflow to `frontend-ci.yml` (D21).

### The Delivery app

- **`public/assets/config.json`**: the shipped runtime config (see §1). It has no secret: a public client id and
  public addresses only. `core-config` rejects any extra key.
- **`public/favicon.ico`**: copied from the Customer app.
- **`src/index.html`**: title "Talabat Agent" and `viewport-fit=cover`, so `env(safe-area-inset-*)` reports the notch
  and home-indicator areas. There is no `theme-color` meta: the token scan forbids a hex outside the stylesheet.
- **`src/main.ts`**, **`src/bootstrap.ts`**: see §2. `bootstrapDelivery()` exists so a test can run exactly what
  production runs.
- **`src/bootstrap-failure.ts`**: a copy of the Customer's plain-DOM failure view. It is plain DOM because Angular is
  not running when it is needed. It is a copy rather than a shared-ui export to keep the Customer app untouched in
  this ticket. See the follow-up in §4.
- **`src/app/app.ts`**: the root component: the auth error banner (`role="alert"`) and the router outlet.
- **`src/app/app.config.ts`**: the providers from §2. It has no Delivery error mapping yet: the Delivery's typed
  error union (D22) arrives with the first screen that calls the API.
- **`src/app/app.routes.ts`**: the shell route and its lazy children.
- **`src/app/core/config/delivery-poll-intervals.ts`**: `DELIVERY_POLL_KEYS`, the `DeliveryPollIntervals` type and
  the `DELIVERY_POLL_INTERVALS` token. These live in the app's `core`, not in `core-config`: the shared library knows
  no app's keys (ADR-0002 decision 2).
- **`src/app/core/config/provide-delivery-config.ts`**: the config provider (see §2).
- **`src/app/core/auth/delivery-auth-options.ts`**: what the Delivery tells `core-auth` about itself.
- **`src/app/layout/delivery-shell.component.ts`**: the shell. It is a layout component, so it lives in `layout`,
  not in a feature. It is the only eager component.
- **`src/app/layout/bottom-nav.component.ts`**: the three tabs from a typed list, rendered with `@for`. Each link
  has a text label (icons are `aria-hidden`), `RouterLinkActive` for the visual mark and `ariaCurrentWhenActive` for
  screen readers.
- **`src/app/features/{queue,active-delivery,history,not-found}/*.page.ts`**: placeholder pages, one feature folder
  each, so T5–T7 grow inside their own folder and features never import each other. History already carries its
  D19 title, "Your deliveries". Not-found uses the shared `tal-state` / `tal-button` classes on an `<a>`, so the way
  back is a real link and the 64px primary action.
- **`src/styles.css`**: the operations skin (see §4). It imports Tailwind, the CDK overlay CSS and the shared-ui
  primitives sheet, declares the same self-hosted fonts and the same `@theme` tokens as the Customer, sets every
  semantic `--tal-*` value, and adds the `tal-ops-*` shell classes.

### Shared and Customer (no behaviour change)

- **`projects/shared-ui/src/styles/primitives.css`**: `.tal-button--size-lg` now reads `min-height:
  var(--tal-touch-target-lg)` instead of a fixed `3.125rem`. This is the only shared change. Without it the Delivery
  app could not give its primary lifecycle action 64px without redefining a shared primitive.
- **`projects/customer/src/styles.css`**: sets `--tal-touch-target-lg: 3.125rem`, the old literal. Customer pixels do
  not change.
- **`projects/customer/.../menu-product-card.component.spec.ts`**: its assertion `min-height: 3.125rem` in the
  large-button rule became two assertions: the Customer sets `--tal-touch-target-lg: 3.125rem`, and the rule reads that
  variable. It proves the same 50px as before.
- **`projects/shared-ui/src/lib/primitives-stylesheet.spec.ts`**: a new test that both button sizes read app-set
  variables.

### Tests (Delivery)

- **`src/app/core/config/provide-delivery-config.spec.ts`** (#17): `BASE_PATH`, `APP_CONFIG` and the poll intervals
  from a valid config. It also checks refusal of a missing Delivery poll key and of a Customer poll key, and awaits the
  initializer promise too, so the expected rejection is never an unhandled one.
- **`src/runtime-config.spec.ts`** (#17): the committed `config.json` parses and names the right hosts, client, scopes
  and intervals.
- **`src/bootstrap.spec.ts`** (#17): a malformed or unreachable config makes `bootstrapDelivery()` render the failure
  view, without the error message.
- **`src/app/app.routes.spec.ts`** (#18, #19, #20): through `RouterTestingHarness` and the real routes. It covers
  `/` → `/queue`, the three tabs in order with their hrefs, each tab page inside the shell with exactly that tab
  `aria-current="page"`, a tap moving the mark, not-found with "Back to the queue" and no tab marked, and a route-config
  walk proving that every feature route is lazy.
- **`src/design-tokens.spec.ts`** (#21): it scans every Delivery `.ts/.html/.css` file. It bans FoodDash tokens,
  banned fonts, the banned red, gradients, teal, physical direction utilities (`pl-`, `mr-`, `left-`, `text-right`, …)
  and properties (`margin-left`, `left:`, `safe-area-inset-right`, …), and any hex outside `styles.css`. It also
  requires the Delivery `@theme` block to **equal** the Customer's.
- **`src/operations-skin.spec.ts`** (#22): it checks the 56px and 64px variables, 16px body text, the bottom-nav
  links carrying the class whose rule reads `--tal-touch-target`, the 30rem centred column, safe-area padding, the
  primitives sheet imported and not redefined, and every semantic variable that sheet reads being set.

### Docs

- **`talabat-web/DESIGN.md`**: the new §8.1 "Delivery operations skin". The token-location note now names the
  Delivery stylesheet too.
- **This walkthrough.**

## 4. Tricky concepts and decisions

- **Why a `bootstrapDelivery()` function?** Catalogue #17 says "a bad config shows the bootstrap failure view". The
  Customer only unit-tests `renderBootstrapFailure()` on its own, so nothing proves that `main.ts` calls it. Moving
  the `catch` into an exported function lets the test run the real `bootstrapApplication` with the real `appConfig` and
  a stubbed `fetch`. The config initializer rejects, so the bootstrap rejects, and the view appears. `main.ts` keeps
  only the silent-frame check.
- **Unhandled rejections are failures.** The first green run passed every assertion but Vitest reported two
  "Unhandled Rejection" errors. The refusal tests awaited only `APP_CONFIG_READY`, while Angular's
  `ApplicationInitStatus` held a second promise over the same rejection that nobody awaited. Awaiting
  `donePromise` too, as the Customer spec does, fixed the cause rather than hiding the noise.
- **One shared variable instead of a redefined primitive.** The shared large button was fixed at 50px, but the agent's
  primary lifecycle action must be 64px (D6). There were three options. (a) Redefine `.tal-button--size-lg` in the
  Delivery stylesheet: two sources of truth, which the Customer's own spec forbids for itself. (b) Wrap the button with
  a Delivery-only selector that reaches into the primitive: the same problem, hidden. (c) Let the primitive read a
  semantic variable each app sets. Option (c) follows ADR-0002 decision 2 ("driven by semantic variables, each app
  sets the values") and keeps the Customer at 50px. It touched one Customer assertion. That assertion was rewritten to
  prove the same value through the variable, not loosened.
- **The same tokens, proven.** "Same direction A tokens" is easy to say and easy to drift from. The Delivery `@theme`
  block is copied from the Customer, and a test compares the two maps key by key. Changing a token now means changing
  both stylesheets in one reviewed PR. Extracting a shared token sheet would remove the copy, but it changes the
  Customer stylesheet's structure. That is a separate refactor, not part of this ticket.
- **Touch targets in `rem`, not `px`.** `3.5rem` and `4rem` are 56px and 64px at the default 16px root size, and they
  grow when the agent raises the browser font size. The headless check measured the bottom-nav items at 65px: 56px
  minimum, plus the 3px indicator border and the label.
- **The current tab is not colour alone** (user story 63). It is hibiscus, bold, has a 3px bar on its block-start edge,
  and is announced with `aria-current="page"`. The test asserts the attribute, because a screen reader user depends on
  it, and the class cannot be seen in jsdom anyway.
- **Logical properties and safe areas.** Everything uses block and inline properties (`padding-block-end`,
  `border-inline`, `inset-block-end`, `margin-inline: auto`), so a `dir="rtl"` document mirrors with no extra CSS. The
  safe areas use only `env(safe-area-inset-top|bottom)`: the inline insets are physical (left and right), which
  DESIGN.md §6 forbids. `viewport-fit=cover` in `index.html` is what makes those insets non-zero on a notched phone.
- **A sticky, not fixed, bottom navigation.** `position: sticky; inset-block-end: 0` inside the flex column keeps the
  navigation at the bottom of short pages and in thumb reach on long ones. It also stays inside the 30rem column on
  wide screens. A `fixed` bar would span the whole window and need a reserved padding in `main`, like the Customer's
  cart entry.
- **No desktop layout** (constitution: mobile-first, no desktop breakpoints). The only media query frames the column
  with `line` borders once the window is wider than the column. Nothing reflows.
- **Lazy routes, proven twice.** The route walk catches a `component:` route. It cannot catch an eager *import*, for
  example the shell importing a page class. The production bundle audit catches that, because the page's source would
  then appear among the main bundle's inputs.
- **What is in the main bundle.** The production build reports 381.68 kB raw (92.97 kB transferred) initial. The
  largest parts are Angular itself, `oidc-client-ts` and a generated Delivery service, the same pattern as the
  Customer's main bundle. The budgets have plenty of room.
- **Zoom.** The app has no horizontal scroll at 320, 768 and 1280 px, nor at 200% zoom on a 1280 px window (a 640 CSS
  px viewport). Like the Customer app, `html` and `body` have `min-width: 320px`, so a 320 px phone at 200% zoom
  (160 CSS px) scrolls sideways. 320 CSS px is the reflow width that WCAG 1.4.10 asks for.
- **Not done here, on purpose:** guards and the sign-in callback (T4), the Delivery error union (D22, with the first
  API screen), the Availability-aware root redirect (T5), the RTL smoke screenshots (Phase 5 gate, D24/D25).
- **Possible follow-up:** `bootstrap-failure.ts` and the `@theme` / `@font-face` block now exist in both apps.
  Moving them into `shared-ui` would remove the copies but changes the Customer app, so it belongs in its own ticket.

## 5. Commit trail

| Commit | Kind | What it proves |
|---|---|---|
| `881796a` test(delivery): runtime config and bootstrap failure view | red | Registers the project; specs fail because the modules do not exist |
| `75b5260` feat(delivery): boot from runtime config | green | Config, auth options, app config, bootstrap; 6 tests pass |
| `a1d8ea1` test(delivery): shell, bottom navigation, lazy routes | red | 8 router-harness tests fail on their assertions |
| `ffbff03` feat(delivery): shell, bottom navigation, lazy pages | green | 14 Delivery tests pass |
| `7f31b99` test(delivery): operations skin and token scan | red | 9 Delivery + 1 shared-ui failures (the scan already caught the `theme-color` hex) |
| `b1a20d5` feat(delivery): operations skin on direction A tokens | green | 25 Delivery, 9 shared-ui and 342 Customer tests pass |
| `96ef483` docs(design): §8.1 | docs | The skin is documented where ADR-0002 says it lives |
| `1a309a9` test(tools): bundle audit for each app | red | `ERR_MODULE_NOT_FOUND` |
| `6aebc1b` feat(tools): audit the Delivery bundle | green | 4 node tests pass; both production builds pass their audits |
| `1fbf7cb` ci: Delivery tests, build and audit | ci | CI runs the second app |

## 6. Self-check questions

1. A teammate adds `"deliveryApiBaseUrl": "…"` to the Delivery `config.json`. What does the agent see, and which line
   of code decides it?
2. Why does the Customer still render a 50px large button after the shared stylesheet stopped saying `3.125rem`? Which
   test would fail if someone deleted the Customer's `--tal-touch-target-lg`?
3. The shell starts importing `QueuePage` to show a badge. Which check fails, the route walk or the bundle audit, and
   why only that one?
4. Why does `bootstrap.spec.ts` stub `fetch` instead of providing a fake `APP_CONFIG`?
5. Name the three ways the current tab is marked, and say which one a screen reader user relies on.
