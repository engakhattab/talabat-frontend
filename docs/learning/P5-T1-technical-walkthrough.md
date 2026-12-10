# P5-T1 — App-neutral config, auth, HTTP errors and shared styles

Ticket: [#30](https://github.com/engakhattab/talabat-frontend/issues/30) · Design:
`specs/007-delivery-agent-app/design.md` (D5, test catalogue T1 #6–#12) · ADR:
`docs/adr/0002-delivery-app-foundations.md` · Phase 5, the "make the change easy" prefactor before the Delivery app.

## 1. Domain and business intent

Phase 5 adds a second app, the *Delivery Agent* app (port 4300). It will reuse the shared libraries, but those were
**Customer-shaped**: `core-config` read `customerApiBaseUrl` and the Customer's order polling keys, `core-auth` only
protected `/api/me` and fell back to `/restaurants`, `core-http` owned the Customer's error codes, and the shared-ui
primitives were styled by the Customer's stylesheet.

Design decision **D5** (ADR-0002, decision 2): the `core-*` and `shared-*` libraries become **app-neutral**, and each
app supplies its own domain values. The rule this enforces is constitution Principle III: dependencies point
`apps → features → core-* → api-*`, and `core-*` stays domain-neutral.

T1 adds **no business rule and changes nothing a customer sees or does**. Every rule the UI depends on is still decided
by the backend (Principle I):

| Concern | Who decides | What T1 changed |
|---|---|---|
| Which API the app calls | Deployed runtime config | Key renamed to `apiBaseUrl`; validated the same way |
| Who may call `/api/me` | Backend (`customer.api` scope, Customer role) | The app now *names* its protected prefix; core-auth still attaches the token only on exact origin + path boundary |
| What an error means | Backend ProblemDetails `errorCode` | core-http passes it on as an **untrusted** string; the Customer maps it to its typed codes |
| How primitives look | `talabat-web/DESIGN.md` (direction A) | Rules live in shared-ui; the Customer sets the values |

## 2. Flow through the app

**Startup.** `main.ts` boots with `appConfig`. `provideCustomerConfig()` (Customer `core/config`) calls core-config's
`provideAppConfig({ pollKeys: CUSTOMER_POLL_KEYS, pollIntervals: CUSTOMER_POLL_INTERVALS })`. An app initializer
fetches `/assets/config.json` and runs `parseAppConfig(body, pollKeys)`:

- the four neutral keys (`identityAuthority`, `apiBaseUrl`, `clientId`, `scopes`) go to `APP_CONFIG`;
- the Customer's `orderStatusPollMs` / `orderListPollMs` go to the Customer's own token `CUSTOMER_POLL_INTERVALS`;
- any other key (a secret, a typo, the old `customerApiBaseUrl`) fails startup with `AppConfigError`, and the existing
  bootstrap failure view shows.

`provideCustomerConfig()` also sets the generated client's `BASE_PATH` from `APP_CONFIG.apiBaseUrl`.
`provideAuth(config, ready, CUSTOMER_AUTH_OPTIONS)` hands core-auth the Customer's `{ protectedPathPrefix: '/api/me',
fallbackUrl: '/restaurants' }` through the `AUTH_APP_OPTIONS` token.

**A request.** A page or store calls a generated `api-customer` service. The interceptors, in order:

1. `correlationIdInterceptor` adds `X-Correlation-Id`.
2. `authInterceptor` reads `AUTH_APP_OPTIONS.protectedPathPrefix` and calls
   `isProtectedApiRequest(url, apiBaseUrl, '/api/me')`. The token is attached only when the request origin equals the
   API origin exactly **and** the path is `/api/me` or starts with `/api/me/` (path boundary: `/api/meevil` is not).
3. `customerErrorInterceptor` (Customer `core/errors`) — on the way back, see below.
4. `problemDetailsInterceptor` (core-http) — innermost, sees the raw `HttpErrorResponse` first.

**The way back, on an error.** Interceptors handle errors in reverse order:

- `problemDetailsInterceptor` turns the `HttpErrorResponse` into an `HttpTransportError`: `status`, the backend
  `errorCode` **as an untrusted string** (dropped unless it is a non-empty string), `title`/`detail` only when they are
  strings, `isNetworkError` for status 0, and the raw `body`.
- `customerErrorInterceptor` maps it to the Customer's `AppError` with the Phase 3 rules, unchanged: a code the Customer
  knows keeps the backend title and detail; any other code becomes `AppErrorCode.Unknown` with "Something went wrong";
  status 0 is "Cannot reach the server"; the raw body survives only as `rawError` for the typed 422
  `CheckoutUnavailableResponse`.
- `authInterceptor` still sees `status` 401/403 on that `AppError` for eligible requests and clears the session.
- Features branch on `AppErrorCode` and render their loading / error / empty / data states exactly as before.

**Read side.** The order details and order list pages read `CUSTOMER_POLL_INTERVALS` instead of `APP_CONFIG`; the
poll scheduler (stop on terminal status, hidden tab, destroy) is untouched.

## 3. File-by-file breakdown

### core-config (`@talabat/core-config`)
- `app-config.ts` — `AppConfig` is now the four neutral keys. New `PollIntervals<K>` type: a record of positive
  integers keyed by names **the app** chooses. No app name appears here.
- `provide-app-config.ts` — `parseAppConfig(value, pollKeys)` returns `{ config, pollIntervals }`; the allowed key set
  is the neutral keys plus the app's poll keys, and a poll key may not shadow a neutral key. `provideAppConfig(options?)`
  provides `APP_CONFIG` and, when given, the app's poll-interval token. Both throw if read before initialisation.
- `provide-app-config.spec.ts` — the Phase 3 cases with the renamed key, plus: Customer-named key rejected, a non-http
  API scheme rejected, the neutral keys alone accepted, poll keys an app does not own rejected, shadowing rejected.

### core-auth (`@talabat/core-auth`)
- `auth-app-options.ts` (new) — `AuthAppOptions { protectedPathPrefix, fallbackUrl }` and `AUTH_APP_OPTIONS`. This is
  how each app describes itself to core-auth.
- `auth.interceptor.ts` — `isProtectedApiRequest(url, apiBaseUrl, prefix)` replaces `isProtectedCustomerRequest`. Same
  origin + path-boundary logic; a malformed prefix (`''`, `/`, `api/me`, `/api/me/`, `//api`) never matches.
- `return-url.ts` — `AUTH_FALLBACK_URL` (`/restaurants`) is gone; `safeReturnUrl(value, fallback)` requires the
  fallback.
- `auth.guard.ts`, `auth.store.ts`, `oidc-client.adapter.ts`, `provide-auth.ts` — read the fallback from the app's
  options. `provideAuth` takes the options as its third argument.
- `oidc-config.ts` — `AuthRuntimeConfig.apiBaseUrl` (renamed).
- Specs: the old `/api/me` cases kept; new `/api/agent` accept/reject tables (lookalike path, other origin or port,
  lookalike host, Identity origin, assets, another app's prefix), a second interceptor suite for an `/api/agent` app,
  and a guard test with a non-Customer fallback.

### core-http (`@talabat/core-http`)
- `http-transport-error.ts` (new) — `HttpTransportError` and `isHttpTransportError`. The `kind: 'http-transport'`
  brand makes the guard exact instead of shape-guessing.
- `problem-details.ts` (new) — `TalabatProblemDetails`, moved out of the deleted `app-error.ts`.
- `problem-details.interceptor.ts` — builds the transport error; knows no app codes and no checkout shape.
- `app-error.ts` — **deleted** (its Customer content moved to the Customer app).
- `core-neutrality.spec.ts` (new) — the source scan: no Customer name, route, API path or error code in any `core-*`
  production `.ts` file. Specs are excluded because they configure the libraries with example app values.
- `tsconfig.spec.json` — Node types for the scan (same as the Customer spec config).

### shared-ui (`@talabat/shared-ui`)
- `src/styles/primitives.css` (new) — the primitive rules (button, card, input, status chip, spinner, states, dialog
  panels, visually-hidden, host `display`, `tal-spin`). It reads only `--tal-*` semantic variables, listed at the top of
  the file. Layers are unchanged: primitives in `@layer components`, dialog panels unlayered.
- `primitives-stylesheet.spec.ts` (new) — the sheet exists, styles every primitive class, and has no literal colour
  and no app theme token. `tsconfig.spec.json` gains Node types.

### Customer app
- `public/assets/config.json` — `customerApiBaseUrl` → `apiBaseUrl`.
- `core/config/customer-poll-intervals.ts`, `core/config/provide-customer-config.ts` (+ spec) — the Customer's poll
  keys and token, and its config wiring including `BASE_PATH`. They live in the app's `core/` because they are the
  Customer's runtime facts, shared by its features, and not domain-neutral.
- `core/auth/customer-auth-options.ts` — `/api/me` and `/restaurants`, used by `provideAuth` and by the Customer's own
  `safeReturnUrl` calls (checkout, onboarding and profile guards, onboarding page).
- `core/errors/app-error.ts` — `AppErrorCode`, `AppError`, `isAppError`, moved verbatim from core-http.
- `core/errors/customer-error.interceptor.ts` (+ spec) — the mapping. The spec is the old core-http ProblemDetails
  spec with identical assertions, now run through `[customerErrorInterceptor, problemDetailsInterceptor]`.
- `app.config.ts` — wires the above.
- `styles.css` — imports the shared sheet, sets the `--tal-*` values from the direction A tokens, keeps only
  Customer rules (stepper, RTL icon, cart entry, dialog card).
- `shared-primitives.spec.ts` (new) — the Customer imports the shared sheet, does not redefine primitives, and sets
  every variable the sheet reads.
- Feature and spec files — import `AppError` from `core/errors/app-error` instead of `@talabat/core-http`; order pages
  read `CUSTOMER_POLL_INTERVALS`; specs that run the real guard or store provide `AUTH_APP_OPTIONS`.
- `ui/text-contrast.spec.ts`, `menu-product-card.component.spec.ts` — read the CSS the Customer ships (its sheet plus the
  shared sheet); the contrast lookup follows `var()` references. Assertions unchanged.
- `e2e/support/test-data.ts` — the preflight checks `apiBaseUrl`.

## 4. Tricky concepts and decisions

- **Why the poll keys get their own token.** One `InjectionToken` cannot be generic per app, and an index signature on
  `AppConfig` would type `identityAuthority` as `string & number`. So `APP_CONFIG` holds only neutral keys, and the app
  passes its own `InjectionToken<PollIntervals<K>>`. The Customer keeps compile-time names (`orderStatusPollMs`) and
  core-config never learns them.
- **Strictness is kept.** The allow-list is "neutral keys + the app's poll keys", so `customerApiBaseUrl` (or a leaked
  `clientSecret`) still stops startup instead of being ignored.
- **Fail closed on the prefix.** A wrong prefix such as `api/me` or `/` must not widen token sending. The regex
  `^(\/[^/]+)+$` rejects it and `isProtectedApiRequest` returns `false`, so a misconfigured app sends no token.
- **Why the mapping is an interceptor, not a helper.** Features already catch `AppError` from the generated client. A
  Customer interceptor between auth and ProblemDetails keeps every feature unchanged except for one import path, and
  `authInterceptor` still sees the same `status` field.
- **Untrusted means untrusted.** core-http keeps the raw title, detail and body, because it cannot know which codes are
  safe to show. Hiding them for unknown codes is now the Customer mapping's job, and its spec proves no raw backend text
  or trace id leaks for an unknown code. `Object.hasOwn` replaces the old `raw in AppErrorCode`, which would have
  accepted a prototype name such as `toString`.
- **Why a source scan, not a type test.** A Customer word can creep into a comment, a default value or a string, which
  types do not catch. The scan reads `core-*` sources; it already caught two Customer examples in new doc comments
  during this ticket. Its "Order" rule matches word-start `order`, not `PollMs`, because the Delivery app will
  legitimately have its own `…PollMs` keys.
- **CSS behaviour change check.** Moving rules between files can change the cascade. The production CSS before and
  after has the same 360 rules once the `--tal-*` indirection is inlined; the only other difference is
  `rgb(42 27 20 / 45%)` vs the equal `#2a1b1473`. The shared rules still sit in `@layer components`.
- **Not taken:** a generic `mapProblemDetails(knownCodes)` helper in core-http (the issue moves the mapping into each
  app); moving the stepper CSS (it is an order-status component, Customer-only); bundling the stylesheet into the
  shared-ui npm package (the workspace imports it by path; nothing publishes the libraries).

## 5. Commit trail

| Commit | Kind | What it proves |
|---|---|---|
| `6ff5712` | red | core-config tests for neutral keys and app-owned poll keys fail (API missing) |
| `87ba201` | green | core-config neutral; Customer config wiring; `config.json` renamed |
| `20da245` | red | core-auth tests for an app-supplied prefix and fallback fail |
| `980d7d4` | green | `AUTH_APP_OPTIONS`, `isProtectedApiRequest`, Customer `/api/me` + `/restaurants` |
| `87a7545` | red | transport-error, neutrality scan and Customer mapping tests fail |
| `1c2d34a` | green | core-http neutral; Customer owns `AppErrorCode` and its interceptor |
| `72ee4b7` | red | shared stylesheet tests fail (sheet missing, primitives in Customer CSS) |
| `d360c69` | green | `shared-ui/src/styles/primitives.css`; Customer sets the semantic values |

Gates run on the final commit: all six unit suites, `api:verify`, `build:customer:production` (bundle audit).

## 6. Self-check questions

1. Why does `parseAppConfig` still reject `customerApiBaseUrl` instead of ignoring it, and what would go wrong if it
   ignored unknown keys?
2. The Delivery app will set `apiBaseUrl: 'https://api.example'` and `protectedPathPrefix: '/api/agent'`. Which of
   these get a token: `https://api.example/api/agent`, `https://api.example/api/agents/1`,
   `https://api.example.evil/api/agent/status`? Why?
3. In `withInterceptors([correlationId, auth, customerError, problemDetails])`, which interceptor sees an error first,
   and what type does `authInterceptor` receive?
4. Why is a backend `errorCode` "untrusted" in core-http but typed in the Customer app?
5. A new primitive needs a warning border. Which file gets the rule, which gets the colour value, and which test would
   fail if you forgot the value?
