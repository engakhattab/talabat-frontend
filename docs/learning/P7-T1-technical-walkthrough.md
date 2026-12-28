# P7-T1 technical walkthrough: shared parts and the Owner client

Ticket: [frontend #86](https://github.com/engakhattab/talabat-frontend/issues/86) · Spec:
[`specs/009-restaurant-owner-app/design.md`](../../specs/009-restaurant-owner-app/design.md) (D3, D5, D6, tests 1 to 7) ·
Boards: [51](../design/otlob-2026-12/51-order-ring-language.webp), [32](../design/otlob-2026-12/32-owner-menu.webp)

## 1. Domain and business intent

This ticket has no screen. It prepares what the *Restaurant Owner* app needs, in places where all apps can use it.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D3 | The committed Owner contract is used as it is: 20 operations under `/api/owner` | The backend. `api:verify` fails when the client differs from the contract |
| D5 | One poll scheduler. Customer and Delivery behave as before | Their old page tests, which didn't change |
| D6 | `shared-ui` gets the `stuck` ring, a switch and a number with fixed-width digits | `shared-ui`. None of them knows an order |
| D14 | The Owner app will read orders in a hidden tab too, because a new order must ring there | The app will choose it with `pollWhileHidden` |
| D18 | A red segment means "there is a problem with this order" | The app decides when. The *Acceptance Deadline* comes from the server |

The parts only show things. The ring doesn't know what "late" is, and the switch doesn't know what a dish is.

## 2. Flow through the app

### Polling

1. A page creates the scheduler in a field: `createPollScheduler({ intervalMs, poll })`. This is an injection context, so
   the scheduler can inject `DOCUMENT` and `DestroyRef`.
2. The page loads its data by itself. The scheduler starts nothing.
3. The page reports the result: `settled({ ok: true })`. Only now is the next poll planned.
4. The timer ends, `poll()` runs, and the page reports again.

A new poll is planned only after the last one has reported. A slow server therefore never gets a second request from the
timer while the first is still running.

### The switch

A tap → native `click` → `switched` sends the state the person **asks for** → the app calls the API and sets `busy` → the
server answers → the app changes `checked`. The switch never changes itself. If the request fails, it is still right.

### The contract

`owner-api.json` in the backend → `api:copy` (byte copy) → `openapi/owner-api.json` → `api:gen:owner` →
`projects/api-owner/src`. `api:verify` generates again into a temporary folder and compares every file.

## 3. File-by-file breakdown

### `shared-util`

- `poll-scheduler.ts` and its test: the one scheduler. It is in `shared-util` because it knows timers and page visibility
  and no domain. `core-*` would be wrong: it isn't about config, sign-in or HTTP.

### `shared-ui`

- `order-ring/order-ring.component.ts`: the state `stuck`.
- `switch/switch.component.ts`: a native button with `role="switch"`.
- `fixed-number/fixed-number.component.ts`: each digit in its own cell of `0.67em`.
- `styles/primitives.css`: their styles. It reads only `--tal-*` variables, so each app chooses the colours.

### The two apps

- `core/polling/poll-scheduler.ts` is deleted in both.
- Five call sites import the scheduler from `@talabat/shared-util`: the order pages and the order strip in Customer, the
  queue and the active delivery in Delivery. Delivery used `settled(ok, keepPolling)`. It now passes an object, as Customer
  did, because `settled(false, false)` says nothing to a reader.
- `styles.css` sets `--tal-ring-stuck`, `--tal-ring-night-stuck`, `--tal-color-switch-off` and `--tal-font-sans`. A test requires every app to
  set each variable that the shared sheet reads, even one that it doesn't use yet.

### The client and its tooling

- `projects/api-owner/src`: generated. Never edit it. The files around it (`package.json`, `ng-package.json`, two
  `tsconfig`s, `README.md`) are written by hand, like those of `api-delivery`.
- `openapi/owner.config.json`: `stringEnums: false`, so an enum is a union of strings.
- `tools/copy-openapi.mjs`, `api-generator.mjs`, `verify-generated-api.mjs`: the third client. The verifier also holds the
  approved shape: 20 operations, 3 services, 24 models.
- `angular.json`, `tsconfig.json`, `package.json`: the library, its path alias and `api:gen:owner`.

## 4. Tricky concepts and decisions

- **Two kinds of hidden tab.** By default a hidden tab stops the timer, and coming back polls at once. With
  `pollWhileHidden` the timer never stops, so there is nothing to catch up on. The scheduler then doesn't listen to
  visibility at all. If it did, coming back during a running poll would start a second one.
- **A hidden tab can still be slow.** Browsers slow down timers there. The option can't prevent that; the design lists it
  under Known limits.
- **`settled` after destroy.** A request can come back after its page is gone. `destroyed` stops it from planning a timer
  that nobody would ever clear.
- **The gap around the stuck segment.** The red shape is drawn twice: first with a wide line in the background colour, then
  in red. The wide line cuts the space between it and its neighbours.
- **The ring is never mirrored.** It is an SVG with fixed coordinates, so `dir="rtl"` doesn't touch it. The switch does
  follow the reading direction, because it is laid out with flex and logical properties.
- **Why `tabular-nums` isn't enough.** Readex Pro has no such digits. Without cells, "1:11" is narrower than "9:52" and a
  countdown shakes. But single cells swap places in Arabic text, so the whole number is `dir="ltr"`, and a screen reader
  would read them one by one, so it gets one hidden text.
- **Space and Enter.** A native button clicks for both. The test DOM doesn't do that, so the test checks that it is a real
  button and that nothing stops the keys.
- **Busy isn't disabled.** A browser takes the keyboard focus away from a disabled button. While the server answers, the
  switch is only `aria-disabled` and ignores presses, so the person stays where they were. `disabled` is for a switch that
  can't be used at all, for example after a lost connection (D31).
- **An alias for a nullable enum.** The generator writes `OwnerActiveOrderResponseDeliveryStatus` for a nullable
  `DeliveryStatus`. It is the same type under another name, as in the Delivery client.
- **Not done:** the Delivery app keeps its own availability switch. The ticket says that Delivery stays as it is.

## 5. Commit trail

1. `test(api)`: the tooling tests expect a third client. Red.
2. `feat(api)`: the contract, the client and the tooling. Green, and apart from all other code.
3. `test(shared)`: the scheduler, ring, switch and number. Red.
4. `feat(shared)`: the parts, and both apps on the shared scheduler. Green, with the old page tests unchanged.
5. `docs`: `CLAUDE.md`, README and runbook name the new client.
6. `fix(shared)`: what the code review found: the focus of a busy switch, the font of the number, and private types.

## 6. Self-check questions

1. Why does the scheduler not start the first poll itself?
2. What would go wrong if `pollWhileHidden` also polled at once when the tab comes back?
3. Why does the switch send a state and not change itself?
4. Why is the scheduler in `shared-util` and not in a `core-*` library?
5. Why does the fixed-width number need `dir="ltr"`, although "9:52" alone reads correctly in Arabic text?
