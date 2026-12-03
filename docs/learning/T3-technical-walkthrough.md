# T3 technical walkthrough: direction A design system and customer shell

Ticket: [frontend #8](https://github.com/engakhattab/talabat-frontend/issues/8) · Spec:
`specs/006-customer-order-tracking/design.md` (D5, D10, D11, §4 tests 18–23) ·
[ADR-0001](../adr/0001-replace-fooddash-with-direction-a.md) · Design reference: [`talabat-web/DESIGN.md`](../../talabat-web/DESIGN.md).

## 1. Domain and business intent

T3 changes no business rule; it changes what every screen wears, and how the shell behaves around a customer's
**Cart** and **Checkout**. There is no domain term for "header" or "cart entry": those are UI vocabulary, and
`GLOSSARY`/`CONTEXT.md` terms (*Cart*, *Checkout*, *Order*) appear only as the routes the shell steps aside for.

Decisions fulfilled:

- **D1 / ADR-0001**: FoodDash is gone. `talabat-web/DESIGN.md` is the single design reference, expressed as Tailwind v4
  `@theme` tokens in `styles.css`.
- **D5**: direction A ("Cairo evening market"): cream `#F6EFE4`, ink `#2A1B14`, one action colour hibiscus `#8E1B3A`,
  support tones clay, saffron, sand, muted, green; Fraunces + Readex Pro, **Latin subsets only**; banned: Poppins,
  DM Sans, `#DC2626`, heavy shadows, gradients. Shell: a mobile menu (no wrapping) and a cart entry that never covers a
  primary action, totals or a dialog.
- **D5 addition, owner-approved 2026-12-03**: three D5 tones fail WCAG AA (4.5:1) as small text (muted 3.61:1 and clay
  3.81:1 on cream; saffron 1.66:1). The D5 hexes stay for surfaces, accents and icons, and **text uses the `-ink`
  variants** — `muted-ink` `#6E5F54` (5.36:1), `clay-ink` `#A63A24` (5.65:1), `saffron-ink` `#7D5A12` (5.50:1). The rule
  and the measured table are in `DESIGN.md` §2.1.
- **D10**: only the shell is in T3's polish scope. Every other screen gets the new tokens *by role* and no layout change;
  profile, addresses and onboarding are screenshot-checked (test 23).
- **D11**: RTL-ready rules are written into `DESIGN.md` §6, and the shell code obeys them (logical insets only).

What the backend enforces vs. what the UI reflects: nothing in T3 touches data. Hiding the cart entry on `/cart` and
`/checkout` is pure presentation; the checkout guard and the backend still decide whether checkout is possible.

## 2. Flow through the app

T3 has no server call of its own. The flows it changes are UI flows around the existing routes:

**Tokens → screens.** `styles.css` declares `@theme` colours (`--color-action`, …), fonts, radii and shadows. Tailwind v4
turns each `--color-x` into utilities (`bg-x`, `text-x`, `border-x`, `ring-x`), so a template class such as
`text-muted-ink` is only valid because the token exists. That is why the token swap was done *by role* across 28 files
(`food-primary` → `action`, `food-muted` → `muted-ink`, `food-border` → `line`, …): a removed token makes its utility
silently disappear, with no compile error. Test 22 is the guard for that.

**Fonts.** The browser reads the two `@font-face` rules in `styles.css`, downloads a `woff2` only when a glyph in its
Latin `unicode-range` is rendered, and shows fallback text meanwhile (`font-display: swap`). Arabic glyphs are outside
that range, so they go straight to the next family in `--font-sans` / `--font-display` (Segoe UI, Tahoma, Noto Sans
Arabic, Geeza Pro).

**Mobile menu.** `HeaderComponent` → `BreakpointObserver.observe('(min-width: 768px)')` → `toSignal` → `isWide()`.
Below 768px the template renders a **Menu** button (`aria-expanded`, `aria-controls="tal-mobile-menu"`). Click →
`menuOpen` signal → the panel renders with `cdkTrapFocus`, and `afterNextRender` focuses its first link. Escape →
`closeMenu()` → panel removed, focus back on the button. Any `NavigationEnd` from the `Router` → `menuOpen.set(false)`.

**Cart entry.** `CartEntryBarStore.visible` is a `computed` of two signals: the current path (from `NavigationEnd`,
query and fragment stripped) and whether any CDK dialog is open (`Dialog.afterOpened` / `afterAllClosed` →
`openDialogs.length > 0`). `CartEntryBarComponent` renders the link only while `visible()`; `CustomerShellComponent`
reads the **same** signal (both name the field `cartEntry`) and sets `data-cart-entry="shown"` on `<main>`, which a `styles.css` rule turns into
`padding-block-end: var(--tal-cart-entry-space)`.

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `talabat-web/DESIGN.md` (new) | The direction A reference: colour roles, the `-ink` contrast rule with measured ratios, type and font loading, space/radius/elevation, components, the shell, RTL rules, do/don't, skins | Constitution Principle VIII names this file as the only design reference; it sits at the workspace root because it governs every app. |
| `projects/customer/src/styles.css` | Google Fonts `@import` removed; two Latin `@font-face` rules; new `@theme` (cream, ink, action, action-hover, action-tint, clay(-ink), saffron(-ink), sand, line, muted(-ink), open; font stacks with Arabic fallbacks; `tal-` radii; soft ink-tinted shadows); `:root` focus ring and status backgrounds; cart-entry tokens and rules; FoodDash greys replaced | `@theme` is the sole visual source of truth in code (Principle VIII). The cart-entry rules are unlayered so they beat Tailwind utilities on `<main>`. |
| `package.json`, `package-lock.json` | `@fontsource-variable/fraunces`, `@fontsource-variable/readex-pro` (exact 5.3.0) | Self-hosting: no third-party font request, and the build hashes and emits the files. Only the Latin `woff2` files are referenced, not the packages' `index.css` (which would pull every subset, Arabic included). |
| 25 feature/ui files under `projects/customer/src/app/**` plus `app.html` | Utility classes renamed by role (`food-*` → direction A token); no layout change | D10: out-of-scope screens get the tokens, not a redesign. |
| `layout/header.component.ts` | `BreakpointObserver` → `isWide` signal; Menu button + panel below 768px; `CdkTrapFocus`; Escape and navigation close it; links and session action shared via two `ng-template`s rendered with `[ngTemplateOutlet]` | The shell owns the header (layout folder, not a feature). The standalone `CdkTrapFocus` directive is imported instead of `A11yModule`, which would also start CDK's high-contrast detector. |
| `layout/cart-entry-bar.store.ts` (new) | `CartEntryBarStore.visible` (route + open-dialog signals) | A root store so the entry and the shell read one source and can never disagree about the reserved space. It lives in `layout/` because it is shell state, not cart (feature) state. |
| `layout/cart-entry-bar.component.ts` | Rendered only while `visible()`; positioned by the `tal-cart-entry` class (logical insets) instead of `bottom-[…] end-[…env(safe-area-inset-right)]` | Physical `safe-area-inset-right` broke the RTL rule; sizing moved to tokens so the shell can reserve exactly that space. |
| `layout/customer-shell.component.ts` | `<main>` gets `data-cart-entry="shown"` while the entry is visible; the fixed `pb-16` is gone | The reserved space is derived, not guessed. |
| `src/design-tokens.spec.ts` (new) | Test 22: source scan of `projects/customer/src` and `projects/shared-ui/src` (`.css`, `.ts`, `.html`) | A token regression is invisible to the compiler, so a scan is the only test that catches it. |
| `layout/header.component.spec.ts` | Tests 18–19; `BreakpointObserver` stub (wide by default, so the existing tests keep their desktop arrangement) and three routes | The page/component seam with the platform service stubbed (§4 "Seams"). |
| `layout/cart-entry-bar.component.spec.ts` | Test 20 with a real router and a real CDK dialog | Exercises the real signals, not a mocked store. |
| `layout/customer-shell.component.spec.ts` | Test 21 | See section 4 for why it reads `styles.css`. |
| `app/app.routes.spec.ts` | Arrangement only: a wide `BreakpointObserver` stub; the assertion (absolute `routerLink`s) is unchanged | In jsdom there is no `matchMedia`, so CDK reports "not wide"; the test is about link targets, which now sit behind the Menu button on narrow screens (D5). The orchestrating session confirmed this is arrangement, not a weakened test. |
| `projects/customer/tsconfig.spec.json` | `types` gains `node` | Test 22 and test 21 read source files with `node:fs`. |

## 4. Tricky concepts and decisions

- **jsdom has no layout.** It does not evaluate media queries, Tailwind classes or element sizes. So the seams test what
  jsdom *can* observe: the breakpoint as an injected service, the menu as DOM and focus, the cart entry as rendered/not
  rendered, and the reserved space as an attribute plus the stylesheet rules that derive it from the same tokens (test
  21). The real geometry is proven by the screenshots (test 23), not by a unit test.
- **Focus in jsdom.** CDK's `InteractivityChecker` treats zero-size elements as not focusable, and every jsdom element
  has zero size, so `cdkTrapFocusAutoCapture` never moved focus in the test. The header moves focus explicitly with
  `afterNextRender`, which is also clearer in the browser; `cdkTrapFocus` still keeps Tab inside the panel, and its
  anchor elements are what test 19 checks.
- **Zoneless change detection.** Every reactive input is a signal (`toSignal` over the breakpoint, router and dialog
  streams; `signal` for `menuOpen`), so a breakpoint change, a navigation or a dialog opening schedules a render on its
  own — no zone, no manual `markForCheck`.
- **One source for "is the entry shown".** Had the shell computed its padding from its own idea of the route, a future
  route rule could hide the entry but keep the space (or the reverse). `CartEntryBarStore` removes that possibility.
- **Fonts and the budget.** The `woff2` files are emitted as media (Fraunces 36,620 bytes, Readex Pro 31,428 bytes) and
  are not part of the initial budget; the production build reports an initial total of 425.46 kB raw / 105.54 kB
  transfer (styles 27.3 kB), under the 500 kB warning and the 1 MB error.
- **Fraunces at 400–500 without touching screens.** The face is declared for `font-weight: 400 500` and `font-synthesis:
  none` is global, so existing `font-bold` headings render at 500 instead of a faux bold.
- **Not restyling.** `--spacing` stays 6px; changing it would re-space every out-of-scope screen. Shadows were softened
  because heavy shadows are banned by D5.
- **Accessibility.** Menu button and links are ≥ 42px; `aria-expanded`/`aria-controls`; Escape returns focus; the
  focus ring is hibiscus at 30%; small text meets AA through the `-ink` rule.
- **RTL readiness.** The entry uses `inset-inline-end` / `inset-block-end` and no physical safe-area inset.
- **A scan is only as good as its pattern.** The first version of test 22 matched `food-` followed by a letter, which
  missed the bare `rounded-food` utility. The lesson: write the banned pattern from the token *names* you are removing
  (`--radius-food` → `rounded-food`), not from the common prefix.
- **Trade-offs not taken.** A full-screen drawer (more code, same behaviour for three links); hiding the entry by
  scroll position (fragile); loading the fonts' `index.css` (all subsets).

## 5. Commit trail

| Commit | Proves |
|---|---|
| `test(customer): specify that no FoodDash token, Poppins or DM Sans remains (red: …test 22)` | The scan finds 240 violations. |
| `feat(customer): apply direction A tokens and self-hosted Latin fonts (green: test 22)` | Zero violations; production build emits only the two Latin `woff2` files. |
| `test(customer): specify the mobile header menu (red: …tests 18-19)` | No menu button exists. |
| `feat(customer): add the mobile header menu below 768px (green: tests 18-19)` | Menu, focus trap, Escape and navigation close; `app.routes.spec.ts` arrangement. |
| `test(customer): specify when the cart entry bar hides (red: …test 20)` | The entry still shows on `/cart`. |
| `feat(customer): hide the cart entry bar on cart, checkout and open dialogs (green: test 20)` | `CartEntryBarStore`. |
| `test(customer): specify the shell space reserved for the cart entry bar (red: …test 21)` | No `tal-cart-entry` class or reserved-space rule. |
| `feat(customer): reserve shell space from the cart entry tokens (green: test 21)` | Space derived from the entry's tokens. |
| `docs(design): add DESIGN.md for direction A with the -ink text contrast rule` | The design reference. |
| `test(customer): catch the bare rounded-food token in the design scan (red: …test 22)` | `/code-review` found 20 `rounded-food` uses: the old pattern `food-[a-z]` needed a hyphen after `food`, so the bare token slipped through and those corners went square. The widened pattern finds all 20. |
| `fix(customer): replace the removed rounded-food radius with rounded-tal-md (green: test 22)` | Same 0.75rem radius, under a direction A token. |
| `refactor(customer): tokenise the last design hexes and name the cart entry store field` | Review follow-ups: `ink-hover` / `action-line` tokens, `cartEntry` field name, DESIGN.md notes. |
| `docs(learning): add the T3 technical walkthrough` | This file. |
| `fix(customer): draw the cart entry icon in white on hibiscus` | Found on the live screenshot pass: the icon inherited ink (about 1.9:1 on hibiscus); white is 8.87:1. |
| `docs(screenshots): add the T3 out-of-scope and RTL screenshots` | Test 23 evidence, with the test customer name and phone replaced by placeholders in the page before capture. |

## 6. Self-check questions

1. Why does a removed `@theme` colour not break the build, and which test catches it instead?
2. Why does the shell read `CartEntryBarStore.visible` rather than checking the route itself?
3. In jsdom, why did `cdkTrapFocusAutoCapture` not move focus, and what does test 19 check to prove the trap exists?
4. An Arabic heading renders in which font, and why does it not download a Fraunces file?
5. Why is `muted` `#8A7A6E` still a token if no text may use it?
