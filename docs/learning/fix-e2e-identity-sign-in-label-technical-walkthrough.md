# The sign-in button's new label in the E2E helpers (technical walkthrough)

Scope: two Playwright helpers. No app code changes. This is a tooling-only change, so it has sections 1 and 3 only
([README](README.md)).

Pairs with the backend pull request [engakhattab/Talabat_API#98](https://github.com/engakhattab/Talabat_API/pull/98)
(Phase 6b, ticket B3), which is already merged into the backend's `main`. `master`'s live suites need this change now.

## 1. Domain and business intent

No business rule changes. Both live suites sign a person in the way a real person does: they open the app, land on the
`Talabat.Identity` login page, fill the form and press its button.

B3 gives the Identity pages the Otlob look. Board [68](../design/otlob-2026-12/68-first-sign-in.webp) writes the button
as "Sign in", with a small "i". The old page said "Sign In". The helpers look for the button like this:

```ts
page.getByRole('button', { name: 'Sign In', exact: true })
```

`exact: true` makes the match case-sensitive, so after B3 the old name finds nothing. The helper then waits until it
times out, and every live test that needs a signed-in person fails at its first step.

**Why it is needed now.** B3 is merged, so the backend's `main` serves the new page. The old helpers fail against it, and
these work. The new name doesn't match the old page, so a backend from before B3 needs the old helpers. Continuous
integration can't show the difference, because the live suites run by hand only.

**Why `exact` stays.** Without it, Playwright ignores case and also accepts part of a name, so one helper would work with
both pages. It would also accept a button such as "Sign in with another account". A sign-in helper should press exactly
the button it means.

## 3. File-by-file breakdown

| File | What changed | Why here |
|---|---|---|
| `talabat-web/e2e/support/auth.ts` | `signInViaIdentity` presses "Sign in" on the Identity page | The one place where the Customer suite signs in |
| `talabat-web/e2e-delivery/support/agent-session.ts` | `signInAsAgent` presses "Sign in" on the Identity page | The one place where the Delivery suite signs in |

`signInViaIdentity` now presses two buttons named "Sign in". They are on different pages: the first is in the Customer
app's header, the second is on the Identity login page. The `waitForURL` between them keeps them apart.

The field selectors, `#Input_Email` and `#Input_Password`, didn't change: B3 keeps every field, route and result.
