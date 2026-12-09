# Phase 3 gate findings (G1–G4): technical walkthrough

Branch `fix/phase-3-gate-findings` → `feature/phase-3-customer-tracking`. Milestone M1, Phase 3 (Customer order
tracking). The Phase 3 Gate (design `specs/006-customer-order-tracking/design.md` §4, checks 70–75) ran the
Playwright live E2E against the real local stack. Unit tests, `api:verify` and the production build were green, but the
live journey failed. The failures pointed at four real problems that unit tests could not see.

## 1. Domain and business intent

| Finding | Rule or decision | Who enforces it |
|---|---|---|
| **G1** Success status chip text `#3D7A57` on `#E2EEE6` is 4.27:1 | `talabat-web/DESIGN.md` §2.1 text contrast rule (WCAG AA 4.5:1 for small text); constitution UI principle | UI only (no backend role) |
| **G2** Reloading `/orders` while signed in showed *Profile unavailable* | D12 (session restore on reload, fallback (a)); constitution routing rule: `GET /api/me/profile` 404 is the only "no profile" signal | Backend owns the profile; the UI must not invent a profile error |
| **G3** E2E still expected the copy "Order confirmed" | D16: order details show the real *Customer Order Status* (a fresh order is `Placed`); "Order confirmed" had no backend counterpart | Backend: the status comes from the order contract |
| **G4** Checkout was 475px wide at a 320px viewport | Constitution: responsive at 320/768/1280px and 200% zoom | UI only |

G1 is also a document fix. DESIGN.md §2 said chip text "uses `open`", while §2.1 said `open` is for white surfaces
only. The two rules contradicted each other, and T3 followed §2. The new `open-ink` token (`#356C4D`) follows the
existing `-ink` pattern (`clay-ink`, `saffron-ink`, `muted-ink`). It measures 5.17:1 on the delivered chip, 6.17 on
white, 5.40 on cream and 4.69 on sand.

## 2. Flow through the app (G2, the interesting one)

A signed-in customer reloads `/orders`:

1. The page loads fresh, and the token store is in memory only, so there is no user yet.
2. The router matches the `orders` route, whose guards are `canActivate: [authGuard, profileGuard]`.
3. **Angular starts every guard in a `canActivate` array at the same time.** It then picks the result by array order
   (`prioritizedGuardValue`). "`authGuard` before `profileGuard`" decides whose `UrlTree` wins; it does **not** make
   `profileGuard` wait.
4. `authGuard` calls `auth.initialize()`, which restores the session (D12) through Identity (`/connect/authorize` →
   `/connect/token`).
5. Meanwhile `profileGuard` → `ProfileStore.ensureLoaded()` sees `auth.user() === null`. It returns the synthetic 401
   *terminal error*, and the guard returns `/profile-unavailable`.
6. `authGuard` resolves `true`, but `profileGuard`'s `UrlTree` is the first non-`true` result, so the router redirects.
   The store's `effect` then loads the profile, which returns 200. That is why the trace showed a successful profile
   call under an error page, with the customer's name in the header.

**Fix:** when there is no user yet, `ensureLoaded()` first awaits `auth.initialize()`. That method is memoized, so
both guards share the same restore. A signed-in caller skips the `await`, so concurrent callers still share one
in-flight `GET /api/me/profile`. The fix lives in the store, so `onboardingGuard` and `checkoutGuard` (which also call
`ensureLoaded()`) are fixed too.

## 3. File-by-file breakdown

| File | Change | Why there |
|---|---|---|
| `projects/customer/src/app/core/profile/profile.store.ts` | Await `auth.initialize()` when no user is set | The race is about profile state, which the store owns. Fixing each guard would repeat the logic three times |
| `.../core/profile/profile.store.spec.ts` | Red test: `ensureLoaded()` with no user, then `initialize()` sets one → `loaded`; `initialize` added to the `AuthStore` stub | Proves G2 at the unit level without a browser |
| `projects/customer/src/styles.css` | `--color-open-ink` in `@theme`; `.tal-status-chip--success` uses it | `@theme` makes `text-open-ink` a Tailwind utility; the chip class is the only place the pairing is set |
| `talabat-web/DESIGN.md` | `open-ink` in the palette and in the §2.1 table; §2 chip sentence fixed | DESIGN.md is the only design source, so the fix must start there |
| `.../features/profile/pages/profile.page.ts` | The success notice on `bg-sand` uses `text-open-ink` (it was 3.87:1) | Same rule, found by the same spec |
| `projects/customer/src/app/ui/text-contrast.spec.ts` (new) | Reads `styles.css`, resolves each chip's `color` and `background` tokens, computes the WCAG ratio, and checks the profile notice classes | Guards the rule for every chip tone, not just the one that failed. Follows the `readFileSync('styles.css')` precedent in the shell and menu card specs |
| `.../checkout/components/address-selector.component.ts` | `min-w-0` on the `<fieldset>` | G4: see §4 |
| `.../checkout/components/address-selector.component.spec.ts` | Red test for `min-w-0` | jsdom has no layout, so it asserts the class; the live E2E proves the layout |
| `e2e/customer-order.spec.ts` | Asserts the `Placed` chip (G3); reads the name inside *Account details*; restores the viewport after the 320px check | The first two follow T6 and T3 changes. The last one: below 768px the header keeps the account actions in the mobile menu |

## 4. Tricky concepts and decisions

- **Guard concurrency (G2).** Treat guards in one array as parallel. Any guard that reads auth state must await the
  same memoized initialization, or it decides too early.
- **`<fieldset>` and `min-inline-size` (G4).** Browsers give fieldsets `min-inline-size: min-content`. A flex child
  with `truncate` inside it never shrinks, and the fieldset grows to the longest address. `min-w-0` restores normal
  shrinking. The same trap exists for flex items (`min-width: auto`). That is why the inner spans already had
  `min-w-0`, but the fieldset did not.
- **Fixing tests is not weakening them.** G3 follows D16, a business rule the design changed. The name locator was
  ambiguous because T3 put the same name in the header. Each assertion still checks what it checked before, only
  more precisely.
- **Not taken:** making `signOutViaHeader` open the mobile menu. That would hide the real cause: the responsive check
  left the viewport at 320px for the rest of the journey.
- **Why a token, not a darker `open`.** `open` stays right for surfaces, borders and icons, and changing it would
  restyle every "open now" accent. An `-ink` variant only changes text.

## 5. Commit trail

| Commit | Kind | Proves |
|---|---|---|
| `test(customer): add failing Phase 3 gate finding tests G1-G3` | red | 3 failures: chip contrast 4.27, profile notice, `initialize` never awaited |
| `fix(customer): wait for session restore before probing the profile and add open-ink` | green | 313/313 unit tests |
| `test(customer): add failing gate finding test G4 and scope the profile name check` | red | `min-w-0` missing |
| `fix(customer): stop checkout overflowing at 320px` | green | 314/314 unit tests, live E2E 3/3, production build green |
| `docs(learning): ...` | docs | this walkthrough |

## 6. Self-check questions

1. Why does listing `authGuard` before `profileGuard` not stop `profileGuard` from running before the session is
   restored? What does the order *do* decide?
2. Why does `ensureLoaded()` await `initialize()` only when there is no user, instead of always?
3. Why did the long address push the page wider even though every text span had `truncate`?
4. Why is `open-ink` a new token instead of a darker `open`?
5. Which of these four findings could a unit test alone have caught, and why did the live E2E have to find the others?
