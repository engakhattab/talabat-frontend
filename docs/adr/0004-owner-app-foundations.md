# ADR-0004: Owner app foundations: Angular CLI stays, red means a problem, polling in a hidden tab

- **Status**: Accepted (2026-12-28)
- **Log**: this is the **frontend** ADR log. The backend repository has its own.
- **Constitution**: amendment v3.0.0 → **v3.1.0**
- **Design**: [`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md), D2, D5, D14
  and D18; owner grilling 2026-12-28

## Context

Phase 7 adds the third app, `owner`. Three standing rules had to be answered before its first line of code:

- The constitution put off Nx "until 3+ applications", and this is the third.
- `DESIGN.md` kept the order ring with a red segment and "!" for the Admin app, while board 31 shows it on a late order in
  the Owner app.
- Polling stops in a hidden tab, in two nearly equal copies. A kitchen must hear an order while the tablet shows
  something else.

## Decision

1. **The workspace stays on the Angular CLI.** Moving to Nx needs its own decision, for a problem that the CLI can't solve.
   The number of apps is no longer a reason by itself.
2. **The red ring segment with "!" means "there is a problem with this order" in every work app.** In the Owner app it is
   an order past its *Acceptance Deadline*. In the Admin app it will be a stuck order.
3. **One poll scheduler in `shared-util`, and each app chooses whether it runs in a hidden tab.** Only the Owner app does.
4. **Polling now, SignalR in Phase 11.** SignalR will say "something changed" and the app will read it through the same
   generated client. Polling stays, more slowly, as the fallback.

## Alternatives rejected

- **Nx now**: it changes the build, the tests and CI of two finished apps, and gives the Restaurant Owner nothing.
- **Red only in the Admin app**: it keeps one meaning per app, but a cook would see lateness only in small text.
- **A third copy of the scheduler**: a fix would then have to land in three places.
- **SignalR in Phase 7**: it needs backend events that are planned for Phase 11. With polling every 10 seconds an order
  appears after about 5 seconds on average, and the restaurant has 10 minutes to answer.

## Consequences

- The two copies differ a little in how they are called, so Customer or Delivery adapts its calls. What users see doesn't
  change.
- A hidden tab may still be slowed down by the browser. That limit is written in the design.
- Phase 9 reuses the ring's `stuck` state and must not give it a second meaning.
