# Phase 3 gate evidence: technical walkthrough (short: documentation only)

Branch `feature/phase-3-gate` → `feature/phase-3-customer-tracking`. Milestone M1, Phase 3.

## 1. Domain and business intent

The Phase 3 completion gate (`specs/006-customer-order-tracking/design.md` §4 checks 70–75 and §8) asks for proof that
the customer can follow an order through every *Customer Order Status* against the real backend. The backend is
authoritative: every status change in the journey came from the backend's own use cases (`advance-order`
provisioner, Admin API reject/cancel, Delivery API fail), and the UI only had to show it by polling. The gate found
five real problems (G1–G5); they were fixed test-first in #22 and #23 before this evidence was captured.

Owner decisions touched: D12 fallback (a) (session restore by full-page redirect, check 75), D14/D16 (stepper and
order details), and the new G16 (a Delivered order is finished in the stepper).

## 3. File-by-file breakdown

| File | What and why |
|---|---|
| `docs/gate/phase-3/README.md` | The gate report: result per check, the live journey table (orders #9–#14, polling delays), the screenshot matrix, the findings fixed during the gate and the observations handed to Phase 9b. Lives next to the screenshots so the final PR into `master` can link one folder |
| `docs/gate/phase-3/screenshots/*.png` | 87 captures: every touched screen at 320/768/1280 px, 200% zoom and RTL; every status at 320/1280 and RTL; the T3 onboarding and T5 catalog checks. Named `<nn>-<screen>--<variant>.png` so they sort in journey order |
| `docs/gate/phase-3/screenshots/orders.json` | The order ids the journey created, so the report and the database can be matched |

The capture scripts lived in the session scratchpad and are not committed: they need live credentials from the
environment and the local stack, and the repository already has the reusable Playwright E2E for regression.
