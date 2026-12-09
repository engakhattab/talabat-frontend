# Phase 3 gate evidence (M1, Customer order tracking)

Design: `specs/006-customer-order-tracking/design.md` §4 (gate checks 70–75) and §8. Run on 2026-12-09 against the
integration branch `feature/phase-3-customer-tracking` with gate fixes #22 (G1–G4) and #23 (G5) merged, using the
local stack: Identity `:7237`, Customer API `:7056`, Delivery API `:7225`, Admin API `:7310`, customer SPA `:4200`.
Completed tickets: B1, B2 (backend `main`), T1–T8 (#14, #16–#21).

## Results

| # | Check | Result | Evidence |
|---|---|---|---|
| 70 | `ng test` for `customer` and every library | ✅ | customer 315/315 (after G1–G5); core-auth 67, core-config 27, core-http 20, shared-ui 5, shared-util 3; `test:openapi-tools` green |
| 71 | `npm run api:verify` | ✅ | green |
| 72 | `npm run build:customer:production` (bundle audit) | ✅ | initial 433 kB raw / 107 kB transfer, budget 1 MB |
| 73 | Live journey through every status | ✅ (after G1–G5) | Playwright E2E 3/3; screenshots `08`–`19`, orders #9–#14 |
| 74 | RTL smoke of every touched screen | ✅ | every screen has `--rtl-1280` (and most `--rtl-320`); no horizontal overflow |
| 75 | Refresh on a public page while signed in shows the signed-in header | ✅ | `04-restaurants-signed-in-after-refresh` (D12 fallback (a), full-page redirect) |

Deferred screenshot checks: **T5** catalog with photos (`01`, `02`, all sizes) ✅; **T3** onboarding for a user
without a profile (`22`) ✅.

## Check 73: the live journey

Each status change was made by the backend (`advance-order` provisioner, Admin API or Delivery API) while the order
details page stayed open. The status chip changed **by polling alone** (no reload), within the 10 s poll interval.

| Order | Path | How | Seen by polling after |
|---|---|---|---|
| #9 | Placed → Cancelled (by customer, reason chosen in the dialog) | customer cancel (T7) | immediate (own action) |
| #10 | Placed → Accepted → Preparing → Ready for pickup → On the way (PickedUp) → On the way (OutForDelivery) → Delivered | `advance-order` | 5 s, 4 s, 4 s, 5 s, 0 s, 10 s |
| #11 | Placed → Rejected (`RestaurantBusy`) | Admin API `POST /api/orders/11/reject` | 10 s |
| #12 | Placed → Accepted → Cancelled by Admin (`RestaurantRequested`) | `advance-order` + Admin API cancel | 6 s, 10 s |
| #13 | Placed → … → On the way → Delivery failed (`CustomerUnreachable`) | `advance-order` + Delivery API `fail` | 6 s, 9 s |
| #14 | Re-run of the Delivered path after G5 | `advance-order` | 4 s, 7 s |

## Screenshots

`screenshots/<nn>-<screen>--<variant>.png`. Variants: `320`, `768`, `1280` (viewport width in CSS px), `zoom200`
(200% zoom of a 1280 px window = a 640 px layout viewport), `rtl-1280`, `rtl-320` (`dir="rtl"` on `<html>`).
Full-page captures draw the fixed cart button where it sits in the first viewport; in the live page it stays at the
bottom and `main` reserves space for it (DESIGN.md).

| Screens | Variants |
|---|---|
| `01` restaurants (guest), `02` menu (guest), `06` cart, `07` checkout, `08` Placed, `10` cancelled by customer, `20` orders list, `22` onboarding | 320, 768, 1280, zoom200, rtl-1280, rtl-320 |
| `09` cancel dialog | 320, 1280, zoom200, rtl-1280 |
| `11`–`19` every other status | 320, 1280, rtl-1280 |
| `03` Identity login, `21` Identity register (B2), `04` signed-in header after refresh, `05` menu after "Add to cart" | 320, 1280 |

The journey script checked `scrollWidth <= innerWidth` on every capture: **no horizontal overflow** at any size, zoom
or direction (after G4).

## Findings fixed during the gate

| # | Finding | Fix |
|---|---|---|
| G1 | Success chip text 4.27:1 (WCAG AA 4.5); profile notice on sand 3.87:1; DESIGN.md contradicted itself | `open-ink` token `#356C4D` (#22) |
| G2 | Reload of a profile-gated page while signed in showed "Profile unavailable" (guards run concurrently with session restore) | `ProfileStore.ensureLoaded()` awaits auth initialization (#22) |
| G3 | E2E asserted the retired "Order confirmed" copy | asserts the `Placed` chip (#22) |
| G4 | Checkout 475 px wide at 320 px (`<fieldset>` min-content) | `min-w-0` (#22) |
| G5 | Delivered order drawn as still in progress, with "Delivery Agent assigned" | design decision G16; stepper fix (#23) |

## Observations (not gate failures; recorded for later phases)

| Observation | Where it belongs |
|---|---|
| The post-checkout "Order placed" banner stays on the details page while it stays open, even after the status moves on. The design does not say when it should go | Phase 9b polish (or a T8 follow-up) |
| The onboarding form shows "Full name is required" / "Age is required" before the user types (errors are not gated on touched). Present since August; onboarding is out of Phase 3 scope (§6) | Phase 9b (onboarding restyle) |
| In RTL, English sentences show their full stop on the left (Unicode bidi without Arabic copy). Expected until i18n | Phase 9b / i18n |
| Normal customer registration grants the Customer capability at once, so onboarding is only reachable by a signed-in non-customer (here the test Admin; the "You do not have permission" banner in `22` comes from that account, not from a real customer flow) | Note for Phase 9b onboarding work |

## Accounts used (local Development database only)

Provisioner fixtures from `--e2e-provision prepare`: the E2E customer (`sam.e2e@talabat.test`, the provisioner
requires `e2e` in the email), the test Admin and the test Delivery Agent. One extra throwaway customer was registered
through the B2 page. Passwords came from environment variables only and are not recorded here.
