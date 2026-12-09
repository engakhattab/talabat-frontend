# Phase 3 gate finding G5: a Delivered order in the stepper — technical walkthrough

Branch `fix/phase-3-gate-g5` → `feature/phase-3-customer-tracking`. Milestone M1, Phase 3. Found by the live
gate journey (check 73): the screenshot of a *Delivered* order showed its last step as an open circle with
"Delivery Agent assigned" under it, as if the order were still on its way.

## 1. Domain and business intent

- *Customer Order Status* `Delivered` is **terminal**: the order is finished, and polling stops (design §D14).
- The design said "steps before the current one are done, the current one has `aria-current="step"`". Read literally,
  that makes Delivered the *current* step, never a *done* one. That is wrong for a terminal status.
- **Owner decision G16** (recorded in `specs/006-customer-order-tracking/design.md` §7 and the D14 text): a Delivered
  order shows every step done, including Delivered; Delivered keeps `aria-current="step"`; there is no "Delivery Agent
  assigned" line on a delivered order.
- The backend still decides the status and `deliveryAgentAssigned`; the UI only changes how it draws them.

Naming note: "G1–G5" are the gate's finding numbers; "G16" is the next number in the design's owner-decision table.

## 2. Flow through the app

The order details page polls `GET /api/me/orders/{id}` (T6). Each response sets the order signal. `OrderTimelineComponent`
receives `status` and `deliveryAgentAssigned` through `input()`, and a `computed` builds the steps. When the status
becomes `Delivered`, the `computed` re-runs, and the template renders a check mark on every step. Nothing else changes:
the polling, the status chip and the live-region announcement work as before.

## 3. File-by-file breakdown

| File | Change | Why there |
|---|---|---|
| `features/orders/components/order-timeline.component.ts` | A `delivered` flag makes the last step `done`; a new `current` field on each step drives `aria-current`; the failed marker sets `current: true` | The stepper is a presentational component, and the rule is purely about drawing. Splitting "done" from "current" lets a step be both |
| `features/orders/pages/order-details.page.spec.ts` | Test 38 revised (Delivered: all done, `aria-current` still on Delivered); new test: no agent line on a delivered order | The page spec already owns the stepper tests (D14) |
| `specs/006-customer-order-tracking/design.md` | D14 text and owner decision G16 | A test may only be revised when the design revises the rule (constitution, retiring a test) |

## 4. Tricky concepts and decisions

- **Two meanings of "current".** Before, `state === 'current'` meant both "where the order is" (`aria-current`) and
  "not finished yet" (the open circle). For a terminal status these differ, so they are now two fields: `state` for
  the look, `current` for accessibility. Screen readers still hear which step the order is at.
- **Why keep `aria-current` on Delivered.** The step list still answers "where is my order?"; the answer is
  "Delivered". Removing `aria-current` would leave no step marked.
- **Not taken:** hiding the stepper for Delivered (like Rejected/Cancelled). A full green path is the clearest
  "it arrived" signal, and the order list's six dots already show the same.

## 5. Commit trail

| Commit | Kind | Proves |
|---|---|---|
| `test(orders): add failing gate finding test G5 and revise test 38 (design G16)` | red | 2 failures: Delivered drawn as current; agent line shown |
| `fix(orders): show a Delivered order as finished in the stepper` | green | 315/315 unit tests; production build green |
| `docs(learning): ...` | docs | this walkthrough |

## 6. Self-check questions

1. Why could the old code not show a step as both "done" and "the step the order is at"?
2. What would a screen-reader user lose if Delivered lost `aria-current="step"`?
3. Why did test 38 have to change in the red commit instead of after the fix?
4. Why does a `Delivered` order never show "Delivery Agent assigned", even when the backend still sends `true`?
