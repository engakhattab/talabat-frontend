# Hotfix #58: a refresh sends an approved agent to /application (technical walkthrough)

Issue: [engakhattab/talabat-frontend#58](https://github.com/engakhattab/talabat-frontend/issues/58).
Scope: the Delivery app only. One guard was changed: `deliveryAccessGuard` (`core/access`).

## 1. Domain and business intent

No business rule changes here. The terms involved are the **Delivery Agent** (a person whose Identity token carries
the `DeliveryAgent` role) and the **Delivery Agent Application** (what an applicant sees on `/application`). The rules
in play:

- **Design D18**: `/queue`, `/active` and `/history` are for Delivery Agents. A signed-in person without the role goes
  to `/application`. A signed-out person goes to sign-in.
- **Tokens stay in memory only** (constitution, Auth). A browser refresh therefore always starts with no user, and the
  app restores the Identity session with a hidden `prompt=none` sign-in (**D12**, `provideAuthSessionRestore`).
- The guard is **routing only**. The Delivery API checks the role on every call, whatever the guard decides.

The bug: an approved agent who refreshed any agent screen landed on `/application`, which told them that their
application was approved and asked them to sign in again. This also happened in the middle of a delivery.

What the fix promises: the app decides *who may see this screen* only after it knows *who is here*.

## 2. Flow through the app

The Delivery shell route has two guards:

```ts
canActivate: [authGuard, deliveryAccessGuard]
```

The list looks like a sequence: first sign-in, then the role. It is not. The router **starts every guard of a route at
the same time** and uses the order only to **rank the answers** (`prioritizedGuardValue` in `@angular/router` uses
`combineLatest`; it walks the results in order and takes the first one that is not `true`).

Before the fix, on a refresh of `/queue`:

```
router ─┬─► authGuard            await auth.initialize() …………………… pending (hidden iframe to Identity)
        └─► deliveryAccessGuard  auth.user() is null → UrlTree('/application')   ❌ answered too early
                                                       │
        restore answers: agent-1, role DeliveryAgent   │
            authGuard → true                           ▼
        ranked: [true, UrlTree('/application')]  ⇒ the agent is sent to /application
```

`authGuard` did its job. The router then used an answer that had been computed before the session existed. After a
normal sign-in the user is already in memory, so both guards see the same thing and the bug stays hidden.

After the fix both guards wait for the **same** restore:

```
router ─┬─► authGuard            await auth.initialize() ─┐
        └─► deliveryAccessGuard  await auth.initialize() ─┤  one memoised promise, one silent sign-in
                                                          ▼
        agent          [true,  true]                      ⇒ stays on the requested screen
        no agent role  [true,  UrlTree('/application')]   ⇒ /application
        signed out     [false, UrlTree('/application')]   ⇒ authGuard ranks first: sign-in, never /application
```

Below the shell, the empty path runs `availabilityHomeGuard`, which reads `GET /api/agent/status` and opens `/active`
for a Busy agent and `/queue` for everyone else. It sits on a **child route**, and the router checks routes one after
another, parent first (`concatMap` in `runCanActivateChecks`). So it starts only after both shell guards answered
`true`, and by then the session is restored.

Nothing changes on the read side. The pages, their stores and the four view states are the same; they are now
reached after a refresh.

## 3. File-by-file breakdown

| File | Change | Why it lives there |
|---|---|---|
| `projects/delivery/src/app/core/access/delivery-access.guard.ts` | The guard is `async` and awaits `auth.initialize()` before it reads `auth.user()`. The doc comment no longer says "runs after `authGuard`"; it explains the ranking. | The `DeliveryAgent` role is a Delivery app rule, so the guard stays in the app's `core/`. `core-auth` stays domain-neutral and already offers what the guard needs: a memoised `initialize()`. |
| `projects/delivery/src/app/core/access/delivery-access.guard.spec.ts` | New. The guard had no test of its own. 12 cases drive the real routes with a restore that answers late. | Next to the guard it protects. It uses the whole route table on purpose, because the bug was in how two guards work together. |
| `docs/learning/hotfix-58-agent-refresh-access-technical-walkthrough.md` | This document. | Quality Gate 6. |

Paths are relative to `talabat-web/`, except the last one.

Reviewed and **not** changed:

- **`profileGuard`** (Customer) has no such problem. It asks `ProfileStore.ensureLoaded()`, which awaits
  `auth.initialize()` when there is no user yet. That was the Phase 3 gate finding G2 (`e92926d`), and
  `profile.store.spec.ts` covers it: with the wait removed, "waits for auth initialization before probing" fails.
  `onboardingGuard` and `checkoutGuard` make the same `ensureLoaded()` call first.
- **`availabilityHomeGuard`** (Delivery) reads no auth state and starts only after its parent route's guards, as shown
  above. The new spec pins this: no status request goes out before the restore has finished.

## 4. Tricky concepts and decisions

- **Guard order is priority, not sequence.** A guard must not assume that an earlier guard in the same array has
  finished. If it needs something, it awaits that thing itself. Guards on a *parent* route are different: they do
  finish before the child's guards start.
- **Why wait in the guard?** Two alternatives were possible. Moving `deliveryAccessGuard` to a nested child route
  would also work, but then the route structure carries a hidden meaning that the next edit can break. Making the app
  wait for the restore before it starts would delay every screen, and D12 deliberately starts the restore without
  waiting. One `await` states the real dependency where it is used.
- **Why this costs nothing.** `initialize()` stores its promise (`this.initialization ??= …`), so the second caller
  gets the same promise and Identity is asked once. The spec checks that. After the restore, the promise is already
  resolved, so later navigations do not wait for anything real.
- **`initialize()` never rejects.** It catches a failed restore and puts it in `auth.error()`. So the guard needs no
  `try/catch`, and `authGuard` stays the one place that decides what a failure means.
- **The signed-out answer looks wrong but is right.** For a signed-out person the access guard still answers
  `/application`. The router ignores it, because `authGuard` answers `false` and ranks first. Reading "signed out" in
  the access guard too would duplicate a decision that belongs to `authGuard`.
- **Why the old tests missed it.** `agent-access.spec.ts` uses an `AuthStore` double that is signed in from the start.
  That is the state after a sign-in, never the state after a refresh. The new spec uses the **real** `AuthStore` and
  fakes only the Identity adapter, so the test controls *when* the restore answers.
- **How the test creates the race.** It starts the navigation, yields one macrotask (`setTimeout`) so every guard that
  does not wait has already answered, and only then resolves the restore. Without that pause, a guard that waits for
  *something* short, but not for the restore, could still pass by luck.
- **The lesson was already written down.** The [Phase 3 gate walkthrough](fix-phase-3-gate-findings-technical-walkthrough.md)
  says to treat guards in one array as parallel. This guard was added later and missed it, because no test failed. The
  Restaurant Owner app needs the same kind of role guard: copy the `await`, and copy the "restore still pending" test
  with it.

## 5. Commit trail

1. `test(delivery): reproduce the refresh that sends an agent to /application (#58)`: red. `/queue`, `/active` and
   `/history` all end on `/application`.
2. `fix(delivery): decide agent access only after the session restore (#58)`: green. The guard awaits the restore.
3. `test(delivery): pin applicant, signed-out and root redirect access during a restore (#58)`: the outcomes that
   must not change, plus `/`. With the `await` removed again, the 5 agent cases fail (the three screens and both `/`
   redirects). The 7 applicant and signed-out cases pass either way; they are there to catch a fix that opens the
   guard too far.
4. `docs(learning): ...`: this walkthrough.

**Live check** (Chromium, local Identity and Delivery API, the test agent with a delivery in progress). A throwaway
script opened and reloaded each screen; it was not committed.

| Who | Before the fix | After the fix |
|---|---|---|
| Agent on `/queue`, `/active`, `/history`, `/` | 11 of 11 loads ended on `/application` | 20 of 20 loads were right; `/` opened `/active` because the agent is Busy |
| Signed-in person without the role | not run | always `/application` |
| Signed-out person | not run | always Identity's sign-in page, never `/application` on the way |

After the refreshes, no token was found in browser storage.

## 6. Self-check questions

1. `canActivate: [a, b]`: when does `b` start, and when is its answer used?
2. Why did the bug never appear right after a normal sign-in?
3. Both guards call `auth.initialize()`. Why is there still only one silent sign-in?
4. Why is `availabilityHomeGuard` safe without its own `await auth.initialize()`? Which change to the route table would
   make it unsafe?
5. The old guard was synchronous. Would the red test still fail if the restore were resolved *before* the navigation
   started? If so, what does the pause in the spec add?
