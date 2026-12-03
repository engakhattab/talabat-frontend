# T2 technical walkthrough: copy the Customer contract and regenerate the client

Ticket: [frontend #7](https://github.com/engakhattab/talabat-frontend/issues/7) · Spec:
`specs/006-customer-order-tracking/design.md` (D8, §4 tests 16–17, §4.1).

## 1. Domain and business intent

The backend is the system of record for every contract (constitution Principle I). B1 finished the Phase 3 contract:
menu products carry an `imageUrl`, a **Cart** and an **Order** carry a `restaurantName`, and the Order read models carry
the **Customer Order Status** (`Placed`, `Accepted`, `Preparing`, `ReadyForPickup`, `OnTheWay`, `Delivered`,
`Rejected`, `Cancelled`, `DeliveryFailed`), `deliveryAgentAssigned`, and on details the cancellation fields
(`cancelledBy`, `reasonCode`). The **Customer cancel** endpoint (`POST /api/me/orders/{orderId}/cancel`) arrived too.

D8 says the frontend copies that contract once, byte for byte, and regenerates the client once, making only the fixes
the new types force. T2 renders none of these fields: showing status, names and photos is the job of T5, T6 and T7.
T2 only makes the app compile and pass against the true contract.

## 2. Flow through the app

No user flow changes. The read side shifts underneath existing screens:

- `GET /api/me/cart` → `CartApiService` → `CartStore` → cart page: `CartResponse` now has `restaurantName` (nullable,
  because an empty cart has no restaurant). The store builds a local empty cart after "clear cart", so it now sets
  `restaurantName: null` too. It invents nothing, because "no restaurant" is what the backend sends for an empty cart.
- `GET /api/restaurants/{id}/menu` → menu page: `MenuProductDto.imageUrl` (nullable) exists but is not rendered yet.
- `GET /api/me/orders` and `/{id}`: `OrderSummaryDto` / `OrderDetailResponse` gain `status`, `restaurantName`,
  `deliveryAgentAssigned` (and the cancellation fields on details). Existing pages ignore them until T6.

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `talabat-web/openapi/customer-api.json`, `delivery-api.json` | Byte-identical copies from the backend (`npm run api:copy`) | The committed contract is the input to generation and to `api:verify`. The Delivery copy is unused (the copy script moves both). |
| `talabat-web/projects/api-customer/**` | Regenerated once (see section 5) | Generated code, never hand-edited (constitution). |
| `talabat-web/tools/verify-generated-api.mjs` | `orders` approved model count 5 → 10; new `selfReferencingAlias` check over every generated `.ts` file | The count is an approval pin on the contract's shape: changing it records that the 5 new Order schemas are intended. The alias check guards a generator bug (section 4). |
| `talabat-web/tools/verify-generated-api.test.mjs` | Three unit tests for `selfReferencingAlias` (every alias in a file is checked, not only the first) | The tooling seam (`npm run test:openapi-tools`). |
| `talabat-web/openapi/customer.config.json` | `inlineSchemaNameMappings: { "CancelOrder_request": "CancelOrderBody" }` | The generator config is where generated names are decided. |
| `features/cart/cart.store.ts` | Local empty cart sets `restaurantName: null` | The one production fix the new types force (D8). |
| `cart.store.spec.ts`, `cart.page.spec.ts`, `menu-product-card.component.spec.ts`, `restaurant-menu.page.spec.ts`, `order-confirmation.page.spec.ts`, `orders.page.spec.ts` | Fixtures gain the new required fields; no assertion changed | §4.1 allows fixture completion only (test 17). |

## 4. Tricky concepts and decisions

**The self-aliasing `CancelOrderRequest`.** The first regeneration produced
`export type CancelOrderRequest = CancelOrderRequest;`, which TypeScript rejects (TS2456). The cause is upstream
OpenAPI Generator 7.11.0, which the stock `typescript-angular` generator reproduces. The cancel body is an *inline*
schema (`oneOf: [CancelOrderRequest], nullable`) because the backend's body parameter is optional. The generator names
inline request bodies `{operationId}_request`. Here that is `CancelOrder_request`, whose model name is
`CancelOrderRequest`, so the inline alias overwrites the real component. Normalizer options (`SIMPLIFY_ONEOF_ANYOF`
and others) did not help. Renaming the inline body through `inlineSchemaNameMappings` did. The service now takes
`cancelOrderBody?: CancelOrderBody`, where `CancelOrderBody = CancelOrderRequest`. T7 will call it that way.

Trade-offs not taken: hand-editing the generated file (forbidden, and `api:verify` would undo it), and asking the
backend to make the body required (a contract change outside D8's single regeneration).

**Why the verifier got a new rule instead of trusting `tsc`.** `api:verify` passed while the broken alias was
committed, because it only checks that regeneration is reproducible, and a reproducible bug passes that. The
self-alias check makes `api:verify` fail on this class of defect directly, not only when a feature happens to compile
the type.

**The approved count is not a weakened test.** `approvedDomainCounts` pins how many schemas each domain owns, so that
an unintended contract change fails loudly. Raising `orders` to 10 records an intended change. It is the same kind of
step as committing the new contract.

## 5. Commit trail

The client is regenerated exactly **once** (D8), in commit 3.

1. `chore(contract)`: copy the contracts. Red: `api:verify` fails because the client lags the contract.
2. `test(openapi-tools)`: unit tests for `selfReferencingAlias`, including a self-alias that is not the first alias in
   its file. Red: the function does not exist yet.
3. `chore(api-customer)`: one regeneration with everything it needs: the `inlineSchemaNameMappings` config fix, the
   `selfReferencingAlias` check wired into `api:verify`, the approved `orders` count (5 → 10), and the regenerated
   client. Green: tooling unit tests and `api:verify` (test 16), 54 files.
4. `fix(cart)`: the local empty cart sets `restaurantName: null`, the one production fix the new types force.
5. `test(customer)`: fixture completion. Green: customer and library specs (test 17), production build.
6. `docs(learning)`: this walkthrough.

During development the history briefly had two regenerations: the first exposed the self-alias bug, the second fixed
it. It was rewritten before push so the branch matches D8.

## 6. Self-check questions

1. Why does an optional request body in ASP.NET produce an inline `oneOf` schema, and how did that collide with a component name?
2. Why could `api:verify` pass while the generated client did not compile, and what does the new check add?
3. Why is setting `restaurantName: null` in the local empty cart not a client-side business rule?
4. When is changing an approval pin (like `approvedDomainCounts`) legitimate, and when would it be weakening a test?
5. Which ticket first renders `status` and `restaurantName`, and why does T2 deliberately not?
