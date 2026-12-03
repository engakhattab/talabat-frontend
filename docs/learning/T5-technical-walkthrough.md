# T5 technical walkthrough: restaurants and menu with photos

Ticket: [#10](https://github.com/engakhattab/talabat-frontend/issues/10) · Design: `specs/006-customer-order-tracking/design.md`
**D5**, **D6**, §4 T5 (tests 28–31). Builds on B1 (backend photos) and T3 (direction A tokens, cart entry bar).

## 1. Domain and business intent

Browsing the **Catalog** (restaurants) and a restaurant's **Menu** (products) should feel like food, not a form. B1
gave every seeded restaurant and **Menu Product** a CC0 photo and made the contract carry an **absolute** `imageUrl`
on both `RestaurantSummaryDto` and `MenuProductDto` (nullable).

Rules in play:

- **Backend is authoritative (Principle I) / D6**: the backend stores the files, builds the absolute URL from its own
  public origin and decides whether a photo exists. The SPA renders `imageUrl` byte for byte and never builds,
  rewrites or maps an image URL. If the value is `null`, the UI shows a placeholder: that is a *display* decision only.
- **D6 / DESIGN.md "Image placeholder"**: the placeholder is a plain `sand` block (`#EADFCF`) with **no icon**. The old
  cards drew a "picture" SVG on the hibiscus tint; D6 rejects chart-icon placeholders.
- **Accessibility**: the photo is decorative (`alt=""`) because the restaurant or product **name is the heading** right
  next to it; an alt text would only repeat it for screen readers.
- **D5 shell rule**: the floating cart entry never covers a primary action. The menu's "Add to cart" must stay a
  ≥ 42px touch target and stay clear of the cart entry bar.

## 2. Flow through the app

```
/restaurants  (lazy catalog routes, public: no guards)
  └─ RestaurantListPage ─ CatalogService (generated @talabat/api-customer) ─► GET /api/restaurants
        └─ @for restaurant → <tal-restaurant-card [restaurant]>
              imageUrl ? <img alt="" [src]=imageUrl loading=lazy (error)→fallback>
                       : <div data-image-placeholder class="bg-sand" role="img" aria-label="… image unavailable">
/restaurants/:id
  └─ RestaurantMenuPage ─► GET /api/restaurants/{id}/menu
        └─ @for product → <tal-menu-product-card [product] [restaurantId]>
              imageUrl ? <img alt=""> : <div data-image-placeholder aria-hidden="true" class="bg-sand">
              <div data-add-to-cart> <tal-button size="lg"> → (cartEntry) output → page → cart store
```

Nothing in the read path changed: the pages already render loading, error, empty and data states; T5 only changes
what the two presentational cards draw for the data state. No new HTTP, no new store, no new interceptor work (the
image request is a plain `<img>` load, not an `HttpClient` call, so it carries no bearer token).

## 3. File-by-file breakdown

- `features/catalog/components/restaurant-card.component.ts` (modified). `alt` becomes empty; `loading="lazy"` and
  `decoding="async"` keep a long list cheap; the fallback is now a sand `<div>` with no SVG, marked
  `data-image-placeholder`. It keeps `role="img"` + "`<name>` image unavailable" because an existing test (not listed in
  spec §4.1 for rewriting) asserts that accessible fallback; see §4. The broken-image fallback (`(error)` →
  `imageFailed` signal → `computed` `hasUsableImage`) is unchanged.
- `features/catalog/components/menu-product-card.component.ts` (modified). The 80×80 thumbnail now renders the API
  photo or the sand placeholder (`aria-hidden`, decorative), with the same `imageFailed` / `hasUsableImage` signal pair
  as the restaurant card so a 404 photo degrades to the placeholder instead of a broken-image glyph. The action row is
  marked `data-add-to-cart` so test 31 can find it.
- `restaurant-card.component.spec.ts` (modified): tests 28 and 29.
- `menu-product-card.component.spec.ts` (modified): tests 30 and 31.

Why here: both cards are presentational components inside the `catalog` feature: they take `input()` data and emit
`output()` events, and the pages own the data fetching. Nothing moved to `shared-ui`, because a restaurant/product card
is domain-shaped (it knows `RestaurantSummaryDto`), and `shared-*` must stay domain-free. The `bg-sand` utility comes
from the `@theme` token `--color-sand` added in T3, so no colour is hard-coded.

## 4. Tricky concepts and decisions

- **Never build URLs.** Tests 28 and 30 pass a full absolute URL and assert `src` equals it exactly. If a future change
  prefixed a base URL or swapped the extension, the test fails.
- **Testing "never covered by the cart entry bar" in jsdom.** jsdom has no layout, so test 31 checks the *contract*
  instead of pixels: the button uses the `lg` size, the stylesheet keeps `.tal-button` at `min-height:
  var(--tal-touch-target)` (42px) and `lg` at `3.125rem` (50px), and nothing in the card is `fixed` or `sticky`. The
  "not covered" half then follows from T3's test 21: the shell reserves bottom padding equal to the bar for in-flow
  content. Real-browser proof (320/768/1280, 200% zoom) is the screenshot check in the PR.
- **Placeholder semantics differ slightly between the cards.** The menu placeholder is `aria-hidden` (purely
  decorative). The restaurant placeholder keeps `role="img"` with a label because the pre-existing test "uses an
  accessible fallback when the restaurant has no image" requires it, and the issue forbids rewriting tests not listed
  in §4.1. It is harmless (one extra announcement) and flagged in the PR for the owner to decide.
- **Broken images.** A `null` URL and a failed load end in the same placeholder, driven by signals; in zoneless mode
  the `(error)` listener is a template event, so setting the signal schedules the re-render.
- **Red commit bug.** The first red commit wrote `/s+/` instead of `/\s+/` in test 31's stylesheet helper (an escape lost
  while generating the file), so the test failed for the wrong reason. It was fixed in its own `test:` commit before the
  feature commit; the assertion itself was not weakened.
- **Not taken:** `NgOptimizedImage` (needs width/height or `fill` and a loader for absolute third-party origins; adds
  priority/preload rules we don't need for an 80px thumbnail); `srcset` (the backend serves one ~800px WebP).

## 5. Commit trail

1. `test(customer): add failing T5 catalog photo tests 28-31`: red; 4 failures (no empty alt, icon still drawn, no menu
   photo, no `data-add-to-cart` hook).
2. `test(customer): collapse whitespace correctly in the test 31 stylesheet check`: fixes the regex escape.
3. `feat(catalog): render API photos and the sand placeholder on restaurant and menu cards`: green; full `customer`
   suite green.
4. `docs(learning): add the T5 technical walkthrough`: this file.

## 6. Self-check questions

1. Why does the card use `alt=""` instead of the restaurant name, and what would a screen reader say otherwise?
2. Where does the absolute image URL come from, and why must the SPA never prefix it with the API base URL?
3. How does test 31 prove "not covered by the cart entry bar" without a layout engine, and which other test completes
   the proof?
4. What happens, signal by signal, when a photo returns 404?
5. Why do these cards live in the `catalog` feature and not in `shared-ui`?
