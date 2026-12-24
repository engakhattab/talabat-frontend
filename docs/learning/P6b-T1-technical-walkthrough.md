# P6b-T1 technical walkthrough: bring the Phase 6b contracts into the frontend

Ticket: [frontend #66](https://github.com/engakhattab/talabat-frontend/issues/66) · Spec:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) ("What the backend adds",
"Modules", test 16) · Backend: `Talabat_API` `main` at `a856190`, which holds B1, B2 and B3.

## 1. Domain and business intent

The Otlob screens need data the frontend couldn't see: when a restaurant opens, when each stage of an order happened,
who brings the food, and how much cash an agent collects. B1 and B2 added it to the backend. T1 brings the two contracts
over and regenerates both clients. **Nothing on screen changes.** T3 to T7 use the new data.

| Term | New data | Decisions it serves |
|---|---|---|
| *Opening Hours*, *Open*, *Paused* | `opensAt`, `closesAt`, `openState` (list and menu), `isOpen` (menu) | D3, D4, D10, D30 |
| Restaurant | `description`, `imageUrl` on the menu | D5 |
| *Customer Order Status* | `timeline` on order details | D15, boards 62 and 63 |
| *Delivery Agent* | `deliveryAgentFirstName` on order details | D13 |
| Order lines | `productId` | D16 |
| *Queue* and active delivery | `orderTotal`, `dishCount` | Board 66 |
| Active delivery | `customerFirstName` | Board 66 |

**The backend decides, and the UI only reflects** (constitution, Principle I). The backend works out whether a
restaurant is open, in Cairo time. It sums the order, counts the dishes and cuts the first name out of the full name. It
also protects privacy: the queue type has no customer name, address or phone, so no screen can show one by mistake.

## 2. Flow through the app

No route, guard, store or template changed. The same requests now bring more fields back:

- **Market and menu:** `/restaurants` and `/restaurants/:restaurantId` → page → `CatalogApiService` →
  `GET /api/catalog/restaurants` and `GET /api/catalog/restaurants/{id}/menu`.
- **Order details:** `/orders/:orderId` → `authGuard`, then `profileGuard` → page → `OrdersApiService` →
  `GET /api/me/orders/{orderId}`, polled until the order ends.
- **Agent:** `/queue` and `/active` → `authGuard`, then `deliveryAccessGuard` → page → `DeliveriesApiService` →
  `GET /api/agent/deliveries/pending` and `/active`.

The interceptors still add the correlation id, attach the bearer token only under `/api/me` and `/api/agent` (never to the
public catalog), and still turn ProblemDetails into `AppError` or
`DeliveryError`. The four view states are the same. The existing templates ignore the new fields.

### How each new field arrives

These are the generated types, checked against real responses from the running APIs. At 23:00 Cairo time Cairo Grill turned
from `Open` to `OutsideOpeningHours` in the list and in the menu together. The queue was empty that day, so its two new
fields are proven by the contract and by the active delivery, not by a live queue row.

| Field | Type | Real example | Remember |
|---|---|---|---|
| `openState` | `RestaurantOpenState`, a TypeScript **enum** | `"Open"` | T3, T4: use it for the words. `OutsideOpeningHours` may say "Opens at…". `ClosedForNow` never shows a time, even though the hours still arrive |
| `isOpen` (menu), `isActive` (list) | `boolean` | `true` | T3, T4: the same fact under two names. Both are true exactly when `openState` is `Open` |
| `opensAt`, `closesAt` | `string`, never `null` | `"10:00:00"` | T3, T4: a Cairo wall-clock time with no date and no zone. See section 4 |
| `description` (menu) | `string` | `"Charcoal grilled meals and sides."` | T3 |
| `imageUrl` (menu) | `string \| null` | an absolute URL | T3: render it as sent. `null` means no photo |
| `timeline` | `OrderTimelineDto`, never `null` | an object with six keys | T5: the object is always there. Only its times can be `null` |
| `timeline.*At` | `string \| null` | `"2026-12-11T18:40:26.2716969Z"` | T5: UTC instants. `null` means "not reached" or "skipped" |
| `deliveryAgentFirstName` | `string \| null` | `"Talabat"` (the test agent) | T5: set exactly when `deliveryAgentAssigned` is true. It can go back to `null` after a *Release* |
| `productId` (order line) | `number` | `203` | T5: the dish may no longer be on today's menu |
| `orderTotal` | `number` | `125` | T7: a bare number with **no currency**, unlike the Customer's `MoneyDto` |
| `dishCount` | `number` | `1` | T7: counted by quantity, so 2 plates and 1 sandwich are 3 |
| `customerFirstName` | `string`, never `null` | `"Talabat"` (the test customer) | T7: only on the active delivery, never in the queue |

The orders **list** (`OrderSummaryDto`) gained nothing. T5 can't read a timeline or an agent's name there.

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `talabat-web/openapi/customer-api.json`, `delivery-api.json` | Byte copies from the backend. `admin-api.json` was copied too and is identical | The committed contract is the input of generation and of `api:verify` |
| `talabat-web/projects/api-customer/src/**` | Regenerated: new `restaurant-open-state.ts` and `order-timeline-dto.ts`; new fields in four models; two barrel lines; the generator's own `FILES` list | Generated code, never edited by hand |
| `talabat-web/projects/api-delivery/src/**` | Regenerated: new fields in `active-delivery-response.ts` and `pending-delivery-response.ts` | The same |
| `talabat-web/tools/verify-generated-api.mjs` | Approved model counts: `catalog` 4 → 5, `orders` 10 → 11 | The approval pin on the contract's shape. Each new schema is a deliberate step |
| `talabat-web/tools/verify-generated-api.test.mjs` | The same counts, and three tests that state how the new fields are typed. One also fails if the queue type ever gets a customer, drop-off or phone field | The tooling seam, beside the older test that does this for the Delivery timestamps |
| `customer/.../app.routes.spec.ts`, `restaurant-card.component.spec.ts`, `restaurant-list.page.spec.ts`, `restaurant-menu.page.spec.ts` | Fixtures gain the hours and the open state, and the menu ones also `isOpen`, `description` and `imageUrl`. The empty menu now reuses the full fixture | Typed fixtures must be complete responses |
| `customer/.../order-details.page.spec.ts` | `productId`, a timeline for every status, and one `withStatus` helper instead of two copies | The page's own spec. Nothing else needs these timelines yet |
| `customer/.../order-placement.spec.ts` | `productId`, an empty timeline and no agent, for an order just placed | The same |
| `delivery/.../active-delivery.page.spec.ts`, `queue.page.spec.ts` | Total and dish count; the first name only on the active delivery | The same |

No production file in either app changed.

## 4. Tricky concepts and decisions

**A clock time is not an instant.** `opensAt` is `"10:00:00"`: a time on the wall in Cairo.
`new Date("10:00:00")` is an invalid date, so the shared `formatDateTime` would show "—". T3 needs a small formatter of
its own that turns the text into "10:00 AM" (D30). It must not convert between time zones: a customer whose phone is on
London time should still read the Cairo hour. The `timeline` times are the opposite. They end in `Z`, they are real
instants, and `formatDateTime` is right for them.

**Two real closing times that surprise.** Nile Pizza sends `11:00:00` to `01:00:00`, because it closes after midnight. So
never compare `closesAt` with `opensAt` or with the phone's clock; `openState` already has the answer. The test
restaurant is open all day and sends `23:59:59.9999999`. A formatter that expects exactly eight characters breaks on it.

**The status says where the order is, and the timeline only says when.** A kitchen may go from *Accepted* straight to
ready, so `preparingAt` can be `null` on a delivered order. Don't work out the current stage from the times. An order
that ends early has `endedAt` (rejected, cancelled or failed), and a delivered one has `deliveredAt`. D15's two hours
count from `deliveredAt`.

**The two clients write enums differently.** The Customer client uses TypeScript enums, so compare with
`RestaurantOpenState.Open`. The Delivery client uses string unions (ADR-0002). T1 keeps both as they are.

**The total has no currency.** `talMoney` takes `{ amount, currency }`. Given no currency it prints a plain "125". T7 has
to decide where "EGP" comes from. It must never add up lines itself.

**A red that means something.** On this Windows machine `api:verify` was red before any change. 56 of the 97 generated
files were checked out with CRLF line endings, and the verifier compares bytes with the LF output of the generator. A red
like that proves nothing about the contract. The working copies were first rewritten with LF, which changes nothing in
git, and `api:verify` passed for both clients. Only then were the contracts copied. CI runs on Linux and never sees this.

**Fixtures that agree with themselves.** The smallest fix was to add `null` everywhere. That would describe orders the
backend never sends, such as a delivered order without times. So each status has its own timeline, an agent is assigned from
pickup on, and the agent's name follows `deliveryAgentAssigned`. The review caught two mistakes here: orders on the way
without an agent, and orders cancelled by the restaurant without `acceptedAt`. The backend allows neither. This also makes an old test stronger: "no other step has a time" now runs on an order
that does have times. T5 will replace that rule.

**Trade-offs not taken.** `Partial<>` types or casts would have silenced the compiler and hidden the next contract
change. A shared fixture library would be useful only once several specs need the same order.

## 5. Commit trail

1. `test(openapi-tools)`: the approved shape. **Red**, 4 of 15 tests fail: `Model domain counts changed`, and the new
   fields are missing from the generated files.
2. `build(api)`: contracts and both clients, in one commit of their own. **Green** for `api:verify` (test 16).
3. `test`: the typed fixtures. **Green** for the type checks of both apps.
4. `docs(learning)`: this walkthrough.
5. `test`, `docs(learning)`: the review findings (the two fixtures, a stricter queue privacy check, corrections here).

All unit suites (Customer 346, Delivery 188, libraries 158), the tooling tests, `api:verify` and both production builds are
green, and so is the live Customer E2E suite. The live Delivery suite stops in its setup with
`delivery_agent_busy_elsewhere`, because the test agent has held delivery 2 since 2026-12-11. The spec already lists that
as work before the gate.

The red after copying the contracts and before regenerating, shortened:

```text
api:verify customer  exit 1  Missing model projects\api-customer\src\model\orders\order-timeline-dto.ts
api:verify delivery  exit 1  CHANGED  model/deliveries/active-delivery-response.ts
                             CHANGED  model/deliveries/pending-delivery-response.ts
tsc customer specs   exit 2  TS2305: '@talabat/api-customer' has no exported member 'RestaurantOpenState'
                             TS2353: 'timeline' does not exist in type 'OrderDetailResponse'
tsc delivery specs   exit 2  TS2353: 'orderTotal' does not exist in type 'ActiveDeliveryResponse'
```

The type checks ran with the completed fixtures against the old clients. After `npm run api:gen` all four commands exit 0.

## 6. Self-check questions

1. A restaurant sends `openState: "ClosedForNow"` and `opensAt: "10:00:00"`. What does the screen say, and why not the
   time?
2. Why does `formatDateTime` work for `timeline.readyAt` but show "—" for `opensAt`?
3. A delivered order has `preparingAt: null`. Is that a bug? What should the ring show?
4. Why was the first red of `api:verify` worthless, and what made the second one trustworthy?
5. Where would a reviewer notice if someone added the customer's name to the queue contract by mistake?
