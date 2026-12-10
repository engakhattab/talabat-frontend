# Talabat design system: direction A, "Cairo evening market"

This file is the **single design reference** for every Talabat frontend app (constitution v2.0.0, Principle VIII;
[ADR-0001](../docs/adr/0001-replace-fooddash-with-direction-a.md); spec
[`006` D5](../specs/006-customer-order-tracking/design.md)). No other design document may be followed. Changing a colour,
font or rule here is a reviewed `DESIGN.md` change, not a constitution amendment.

In code, the tokens live in the Tailwind v4 `@theme` block (and the `--tal-*` custom properties on `:root`) in
`projects/customer/src/styles.css`, mirrored exactly in `projects/delivery/src/styles.css` (§8.1). A component never hard-codes a colour, font, radius or shadow that has a token.

## 1. Character

A warm evening market, not a generic template: a **cream** canvas, deep **ink** text, and **one** action colour,
**hibiscus**. The support tones (clay, saffron, sand, green) come from spice stalls and the street. Restraint is the
rule: most of a screen is cream, ink and white surfaces; hibiscus marks the one thing to do next.

Structure follows common delivery-app patterns: search and location at the top, category chips, horizontal rails, and
delivery information on cards.

## 2. Colour

| Token (Tailwind name) | Hex | Role |
|---|---|---|
| `cream` | `#F6EFE4` | Page canvas (`html`, `body`, header, mobile menu) |
| `ink` | `#2A1B14` | Body text, headings, icons on light surfaces |
| `ink-hover` | `#4A3329` | Hover state of `ink`-filled (destructive) buttons |
| `action` | `#8E1B3A` | **The one action colour**: primary buttons, active navigation, focus ring, links that act |
| `action-hover` | `#731530` | Hover/pressed state of `action` |
| `action-tint` | `#F5E3E7` | Soft background for a selected option or an error field/notice |
| `action-line` | `#E7BCC6` | Border of an `action-tint` error state |
| `clay` | `#C8553D` | Accent surfaces, illustrations, large display text only |
| `clay-ink` | `#A63A24` | **Text** in the clay role: error messages, accent text, accent hover |
| `saffron` | `#E9B44C` | Highlight surfaces, badges, icons |
| `saffron-ink` | `#7D5A12` | **Text** and borders in the saffron role: warnings, "preparing" |
| `sand` | `#EADFCF` | Quiet surfaces: image placeholders (no icon), neutral chips, skeletons |
| `line` | `#DDD0BD` | Borders and dividers |
| `muted` | `#8A7A6E` | Non-text only: hover borders, disabled outlines, decorative icons |
| `muted-ink` | `#6E5F54` | **Secondary text**: hints, metadata, captions |
| `open` | `#3D7A57` | Open now, success, delivered (surfaces, borders, icons) |
| `open-ink` | `#356C4D` | **Success text**: status chips, success notices |
| white `#FFFFFF` | — | Card, input and dialog surfaces on the cream canvas |

Status chip backgrounds (`--tal-status-*` on `:root`): delivered `#E2EEE6`, preparing `#F8ECD2`, cancelled `#F5E3E7`,
on the way `sand`. Their text uses `open-ink`, `saffron-ink`, `clay-ink` and `ink`.

### 2.1 Text contrast rule (owner-approved addition to D5, 2026-12-03)

**Text uses the `-ink` variants, never the base tone.** The D5 hexes stay for surfaces, accents and icons, but three of
them fail WCAG AA (4.5:1) as small text, so every small text colour in those roles uses its `-ink` variant:

| Tone | On cream `#F6EFE4` | On white | On sand | Use for text? |
|---|---|---|---|---|
| `muted` `#8A7A6E` | 3.61 | 4.13 | 3.13 | **No**: use `muted-ink` |
| `muted-ink` `#6E5F54` | 5.36 | 6.13 | 4.65 | Yes |
| `clay` `#C8553D` | 3.81 | 4.35 | 3.31 | **No** (large display text ≥ 24px only): use `clay-ink` |
| `clay-ink` `#A63A24` | 5.65 | 6.46 | 4.91 | Yes |
| `saffron` `#E9B44C` | 1.66 | 1.89 | 1.44 | **Never** as text: use `saffron-ink` |
| `saffron-ink` `#7D5A12` | 5.50 | 6.28 | 4.77 | Yes |
| `ink` `#2A1B14` | 14.53 | 16.60 | 12.61 | Yes |
| `action` `#8E1B3A` | 7.76 | 8.87 | 6.74 | Yes |
| `open` `#3D7A57` | 4.46 | 5.10 | 3.87 | On white surfaces only (or ≥ 18.66px bold / 24px); 4.27 on the delivered chip, so use `open-ink` |
| `open-ink` `#356C4D` | 5.40 | 6.17 | 4.69 | Yes (5.17 on the delivered chip `#E2EEE6`; added by the Phase 3 gate) |
| white on `action` | — | 8.87 | — | Yes (primary buttons) |

Ratios are WCAG 2.x relative-luminance contrast, measured on the hex values above.

## 3. Type

| Token | Stack | Use |
|---|---|---|
| `font-display` | `'Fraunces Variable'`, Georgia, then Arabic-capable system fonts | Brand, page and section headings, **weights 400–500 only** |
| `font-sans` | `'Readex Pro Variable'`, `'Segoe UI'`, Tahoma, `'Noto Sans Arabic'`, `'Geeza Pro'`, `system-ui` | All UI and body text |
| `font-mono` | `ui-monospace`, Consolas | Codes and ids only |

- **Loading:** both fonts are self-hosted from `@fontsource-variable/fraunces` and `@fontsource-variable/readex-pro`, as
  variable `woff2`, **Latin subset only** (D5, G8), `font-display: swap`. The `@font-face` rules are declared in
  `styles.css` (the packages' `index.css` would pull every subset). Fraunces ≈ 36.6 KB, Readex Pro ≈ 31.4 KB; they are
  separate media assets, not part of the initial JS/CSS budget.
- **Arabic and other scripts** fall outside the Latin `unicode-range` and render in the system fallbacks listed above
  (Segoe UI / Tahoma on Windows, Noto on Android/Linux, Geeza Pro on Apple). The Readex Pro Arabic subset is deferred to
  the i18n phase (spec §6).
- The Fraunces face is declared for weights 400–500 and `font-synthesis: none` is set, so a heavier request
  (`font-bold`) renders at 500 instead of a faux bold. New code writes `font-normal` or `font-medium` on display text;
  the `font-bold`/`font-semibold` classes still on out-of-scope headings are removed in Phase 9b.
- Scale (rem, 16px root): body 0.875 / 1.375 line-height; small 0.75; h3 1.125; h2 1.25–1.5; page title 1.5–1.875;
  brand 1.5.

## 4. Space, radius, elevation

- **Spacing unit:** `--spacing: 0.375rem` (6px). Kept from the previous foundation so no screen outside Phase 3's scope
  reflows; Phase 9b may revisit it.
- **Radius:** `rounded-tal-sm` 6px (chips, small controls), `rounded-tal-md` 12px (cards, inputs, menus),
  `rounded-tal-lg` 16px (dialogs, sheets), `rounded-full` (buttons, the cart entry).
- **Elevation:** soft and ink-tinted only: `shadow-tal-sm` (cards, inputs), `shadow-tal-md` (raised cards),
  `shadow-tal-lg` (floating cart entry, dialogs). Nothing heavier.

## 5. Components

Shared primitives live in `projects/shared-ui` (domain-free) and are styled by the `tal-*` classes in `styles.css`.

- **Button** (`tal-button`): pill, ≥ 42px tall. `primary` = `action` fill + white text (one per view region);
  `secondary` = `action` outline; `ghost` = `muted-ink` text; `destructive` = `ink` fill. Busy state shows a spinner and
  disables the button.
- **Card** (`tal-card`): white, `rounded-tal-md`, `shadow-tal-sm`.
- **Input** (`tal-input`): white, `line` border, `muted` border on hover, `action` border on focus; invalid =
  `clay-ink` border on `action-tint`, message in `clay-ink`, linked with `aria-describedby`.
- **Status chip** (`tal-status-chip`): pill, 0.75rem semibold; colours from §2.
- **Empty / error state** (`tal-state`): centred; error uses `action-tint` with a hibiscus-tinted border.
- **Dialog / sheet**: Angular CDK dialog via `DialogService`; ink backdrop at 45%; white panel `rounded-tal-lg`.
- **Image placeholder**: `sand` block with **no icon** (spec D6).

### 5.1 Customer shell

- **Header** (cream, `line` bottom border): brand in Fraunces. At **768px and above** the full navigation and session
  action sit on one row. **Below 768px** a **Menu** button (`aria-expanded`, `aria-controls`) opens a panel with the same
  links and the session action; focus moves into the panel and is trapped there (`cdkTrapFocus`), Escape closes it and
  returns focus to the button, and any navigation closes it. The header never wraps.
- **Cart entry** (`tal-cart-entry`): a floating `action` pill at the inline-end/bottom corner, sized and placed by
  `--tal-cart-entry-size` and `--tal-cart-entry-offset` (the block-end offset adds the bottom safe-area inset; the
  inline offset does not, because the side insets are physical). It is **hidden** on `/cart` and `/checkout/**` (their own
  totals and primary actions sit there) and **while any dialog is open**. While it is shown, `main` reserves
  `--tal-cart-entry-space` (size + both offsets + the safe-area inset) at its block end, so it can never cover a
  primary action, totals or the last item.

## 6. RTL-ready rules (D11)

- Logical properties only: `ps-*`/`pe-*`/`ms-*`/`me-*`, `start-*`/`end-*`, `inset-inline-*`, `inset-block-*`,
  `padding-block-end`. Never `pl-*`/`pr-*`/`ml-*`/`mr-*`, `left`/`right`, or `env(safe-area-inset-left|right)`.
- Directional icons (arrows, chevrons, the status stepper) flip with `:dir(rtl)` (for example
  `:dir(rtl) .tal-icon-directional { transform: scaleX(-1); }`). No directional icon exists yet, so the rule is added to
  `styles.css` with the first one (the T6 status stepper).
- Text alignment uses `start`/`end`, never `left`/`right`.
- Every screen a phase touches gets an RTL smoke screenshot (`dir="rtl"`, no translation) at its gate.

## 7. Do / don't

**Do**
- Use one `action` element per view region for the thing to do next.
- Put small text in `ink` or an `-ink` variant (§2.1).
- Keep touch targets ≥ 42px (customer) and focus visible (`--tal-focus-ring`, hibiscus at 30%).
- Respect `prefers-reduced-motion` (already global in `styles.css`).
- Give every server-driven view its loading, error, empty/not-found and data states.

**Don't**
- Don't use **Poppins**, **DM Sans** or **Roboto Mono**, or load fonts from Google Fonts.
- Don't use red **`#DC2626`** (or any Tailwind red/blue/amber default) — errors are `clay-ink`.
- Don't use **gradients** or **heavy shadows**.
- Don't use `muted`, `clay` or `saffron` as small text.
- Don't add a second action colour, or hard-code a hex a token already covers.
- Don't reintroduce any FoodDash (`food-*`) token. The `design-tokens.spec.ts` source scan fails the build if you do.

## 8. Skins

Direction A is the base skin of every app. App-specific skins (for example the denser **operations skin** with 56px
touch targets for the Delivery app) are added **here**, as sections of this file, when their phase starts (Phase 5).

### 8.1 Delivery operations skin

The Delivery Agent app (`delivery`, port 4300) is a working tool used on a phone, often while moving, in sunlight and
sometimes with gloves (design `007` D6, [ADR-0002](../docs/adr/0002-delivery-app-foundations.md)). It must look like
Talabat yet never be mistaken for the Customer app.

- **Same tokens.** The `@theme` block in `projects/delivery/src/styles.css` is identical to the Customer's (§2–§4,
  including the 6px spacing unit); the Delivery `design-tokens.spec.ts` fails if they drift. Hibiscus (`action`) stays
  the **only** action colour: no teal, no second accent.
- **Touch targets:** `--tal-touch-target` is **56px** (`3.5rem`) for every control, navigation item and input.
  `--tal-touch-target-lg` is **64px** (`4rem`) for the one primary lifecycle action per screen (the shared
  `<tal-button size="lg">`). The shared primitives read both variables, so the Customer keeps 42px and 50px.
- **Type:** body text **16px** (`1rem` / 1.5rem line-height); page titles in Fraunces 1.5rem, weight 500. Small text
  still follows §2.1.
- **Layout:** mobile-first for about 320–430px. There is no desktop layout: on wider screens the app is the same
  **handset-width column** (`max-inline-size: 30rem`, centred, framed by `line` borders). No horizontal scrolling at
  320px; usable at 200% zoom.
- **Shell:** a slim cream brand bar ("Talabat" in Fraunces plus an ink **Agent** tag, so the app is never confused with
  the Customer's), the page, and a **bottom navigation** (Queue, Active, History) on a white bar. The navigation is
  sticky at the block end of the column; the brand bar pads `env(safe-area-inset-top)` and the navigation pads
  `env(safe-area-inset-bottom)` (logical block insets only, §6).
- **Current tab:** `aria-current="page"`, hibiscus text, bold weight and a 3px hibiscus indicator bar on the
  block-start edge: never colour alone (user story 63).
- **Status** is always written in words (chips use §2 colours as a second cue).
- **Motion:** the global `prefers-reduced-motion` rule applies, as in the Customer app.
- **Fonts:** self-hosted, the same `@font-face` rules and Latin subsets as the Customer app (§3).
