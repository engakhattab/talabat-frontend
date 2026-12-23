# ADR-0002: Delivery app foundations: string enums, app-neutral `core-*`, the operations skin

- **Status**: Accepted (2026-12-10). **Decision 3 is partly superseded by [ADR-0003](0003-adopt-otlob.md)** (2026-12-23):
  the Delivery app's action colour is now plum, on the Otlob palette. Its touch targets, 16px body text and handset-width
  column stay. Decisions 1 and 2 are unchanged.
- **Log**: this is the **frontend** ADR log (`engakhattab/talabat-frontend`, `docs/adr/`). The backend repository has its
  own ADR log; its ADR-0002 is an unrelated decision.
- **Constitution**: amendment v2.0.0 → **v2.1.0** (`.specify/memory/constitution.md`)
- **Design**: [`specs/007-delivery-agent-app/design.md`](../../specs/007-delivery-agent-app/design.md), D2, D5 and D6
  (these decisions) and D10 (this record); owner grilling Q2, Q5, Q6 and Q10
- **Glossary**: the backend [`CONTEXT.md`](https://github.com/engakhattab/Talabat_API/blob/main/CONTEXT.md) (*Delivery
  Agent*, *Delivery Agent Application*, *Availability*)

## Context

Phase 5 adds the second Angular app, `delivery` (port 4300), for the Delivery Agent. Three things stood in the way, and
each is hard to reverse once code depends on it:

- **The contracts lied about three enums.** The Delivery and Admin APIs send `DeliveryAgentStatus`,
  `AgentApprovalStatus` and `VehicleType` as names (`"Available"`), but their OpenAPI documents described them as
  integers. A client generated from those documents would be typed wrong (the Phase 5 preflight saw `"Available"` on
  the wire).
- **The shared foundations were Customer-shaped.** The runtime config key is named for the Customer API, the token
  interceptor knows only `/api/me`, and `core-http` owns the Customer's typed error codes. A second app could not use
  them without either copying them or teaching them about Delivery.
- **The Delivery app needs a different look.** An agent works on a phone, often moving, in sunlight, sometimes with
  gloves. The Customer skin (42px targets, browsing density) is not built for that, while ADR-0001 says every app builds
  on `talabat-web/DESIGN.md` and no other design file may exist.

## Decision

1. **Enums are published as strings by the backend (D2).** Backend ticket B1 (`engakhattab/Talabat_API#62`, merged)
   makes the Delivery and Admin OpenAPI documents describe the three enums as string enums with their real names
   (`Offline/Available/Busy/Suspended`, `PendingApproval/Approved/Rejected`, `Bike/Motorcycle/Car`). The wire format does
   not change, and the Customer contract is untouched. The frontend generates its client from the corrected contract and
   never re-types an enum by hand.
2. **The `core-*` foundations are app-neutral and shared by the Customer and Delivery apps (D5).** No behaviour of the
   Customer app changes (Phase 5 ticket T1):
   - `core-config` reads app-neutral keys (`identityAuthority`, `apiBaseUrl`, `clientId`, `scopes`, plus keys the app
     owns, such as polling intervals) and rejects a missing, malformed or Customer-named key.
   - `core-auth` takes the protected path prefix from each app (`/api/me` for Customer, `/api/agent` for Delivery). It
     attaches the token only on an exact origin match plus a path-boundary match.
   - `core-http` keeps the transport error shape and carries the backend `errorCode` as an untrusted string. Each app
     owns its typed error codes: the Customer's move into the Customer app, and the Delivery app gets its own union
     (D22).
   - `shared-ui` owns the primitive stylesheet, driven by semantic CSS variables. Each app sets the values.
3. **The Delivery operations skin lives inside `talabat-web/DESIGN.md`, and hibiscus is the only action colour (D6).**
   It is section 8.1 of `DESIGN.md` (Phase 5 ticket T3). It uses the same direction A tokens. It sets 56px minimum touch
   targets, a 64px primary lifecycle action and 16px body text. It is mobile-first for about 320–430px, and wider screens
   show a centred handset-width column. Fonts are self-hosted, as in the Customer app.

## Alternatives rejected

For D2 (string enums):

- **Map integers to names in the frontend** (a hand-written enum or a mapping layer): the generated client stays wrong,
  and the frontend would hold a second, hand-kept copy of the contract (Principle II).
- **Patch the copied OpenAPI file or the generated client in the frontend**: generated code is never hand-edited, and
  `api:verify` would no longer prove that the client matches the backend.
- **Make the API send integers to match the documents**: that changes the wire for every current caller, and an
  integer status is unreadable in logs and evidence. The documents were wrong, not the wire.
- **Keep `number` and cast at the call site**: breaks strict typing and is false at runtime.

For D5 (app-neutral foundations):

- **Copy `core-*` into the Delivery app**: two copies of the token and error code drift apart, and a security fix lands
  in one only.
- **Delivery-specific foundation libraries** (for example a `core-auth-delivery`): the same duplication, with a library
  name that hides it.
- **Add Delivery keys beside the Customer ones** (`customerApiBaseUrl`, `deliveryApiBaseUrl`, …): `core-*` would know
  every app's domain, which Principle III forbids, and each new app would edit the shared libraries.
- **One interceptor that protects both `/api/me` and `/api/agent` in every app**: a token could be sent to an API the
  app does not use. Each app names its one protected prefix.
- **One `AppErrorCode` union in `core-http` with every app's codes**: the shared library becomes domain-aware, and a
  Customer change would re-type the Delivery app.

For D6 (operations skin):

- **A separate design file for Delivery**: ADR-0001 rules out a second design reference.
- **A teal accent** (from the old `docs/talabat-delivery-frontend-roadmap.md`): a FoodDash relic and a second action
  colour, so an agent could not tell at a glance which button acts.
- **The Customer skin unchanged**: 42px targets and browsing density are too small and too busy for a phone held while
  riding.
- **Desktop breakpoints for Delivery**: the Decided Standards make `delivery` mobile-first with no desktop layout. A
  centred handset-width column is enough for a wide screen.

## Consequences

- The Delivery client (Phase 5 ticket T2) is generated with string-literal enum types, and features branch on names,
  never on numbers. Any further contract need in Phase 5 stops the phase and goes to the owner.
- T1 touches every Customer HTTP path. The unchanged Customer unit suite and the Phase 3 E2E guard it: they must pass
  without being weakened.
- A future app (Admin, Restaurant Owner) reuses `core-*` by supplying its own config, protected prefix and error union,
  with no change to the shared libraries.
- Until T3 writes `DESIGN.md` section 8.1, the constitution names a section that does not exist yet. T1 and T2 change no
  UI, so nothing is built against it in that window.
- Changing the operations skin's colours or sizes is a `DESIGN.md` change reviewed in a PR, not a constitution
  amendment. Adding a second action colour would reverse this ADR and needs a new one.
