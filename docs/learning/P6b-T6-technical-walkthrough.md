# P6b-T6 technical walkthrough: "You", addresses and onboarding

Ticket: [frontend #71](https://github.com/engakhattab/talabat-frontend/issues/71) · Spec:
[`specs/008-otlob-first-version/design.md`](../../specs/008-otlob-first-version/design.md) (tests 45 and 46) · Boards:
[63](../design/otlob-2026-12/63-first-after-dinner.webp), [65](../design/otlob-2026-12/65-first-wide-screen.webp) ·
Decision: [ADR-0003](../adr/0003-adopt-otlob.md)

## 1. Domain and business intent

A *Customer* keeps three things with us: a name (with an age), a phone number and *Delivery Addresses*. "You" is the one
place to change them, and the one place to leave from.

| Decision | What it means here | Who enforces it |
|---|---|---|
| D1 | There is no welcome screen. Onboarding opens only for an account without a customer profile | `GET /api/me/profile` answers `404 ProfileNotCreated`; the guards route on it |
| D8 | The default address changes only in "You". The tray's choice is for one order | UI. The backend stores one `isDefault` |
| D9 | The first address becomes the default | **UI asks for it** (`makeDefault: true`); the backend doesn't do it by itself |
| Out of scope | No names such as Home or Work, no settings that don't exist yet | UI |

Two backend rules shape the page. Removing the default leaves **no** default, so the page says so and offers "Make it the
default" on the others. And the same address can't be stored twice (`409 DuplicateAddress`).

## 2. Flow through the app

### Opening "You"

`/profile` → `authGuard` → `profileGuard` → `ProfilePage`. The guard has already loaded the profile, so the page only
reads `ProfileStore.profile()`. Without a profile the guard goes to `/onboarding?returnUrl=…`. When nobody can say, it goes
to `/profile-unavailable?returnUrl=…`. Neither guard changed. The error page now uses that `returnUrl`: "Try again" leads
to where the customer was going, or to onboarding if that is the answer.

### Changing the default or removing an address

`AddressCardComponent` (output) → `ProfilePage.change()` → `ProfileStore` → `AddressesApiService` → interceptors → backend.
The answer comes back in one of three ways:

1. **Yes.** The store shows it. After a removal it takes the address out first and then reads the profile again. If that read
   fails, the removal still worked.
2. **A clear no** (`4xx`). The page says "We couldn't …".
3. **Unclear**: no answer, `5xx`, or `AddressNotFound` because another device was faster. The store reads the profile and
   compares. If the wish came true, it was a success.

### Adding an address

"Add an address" → `AddressSheetService.addToAddressBook()` → the sheet of the tray (T4) with only its form →
`DeliveryAddressStore.save()`. The tray calls `saveAndChoose()`, which is `save()` plus choosing. That one difference keeps
D8 true: an address added in "You" doesn't move an order that is being put together.

### Onboarding

`PersonFormComponent` → `OnboardingPage` → `CustomerApiService.createProfile` → `ProfileStore.refreshAfterCreation()` →
`returnUrl`. The tray and the remembered dish live outside this page, so they are still there.

## 3. File-by-file breakdown

### `core/`

- `profile/profile.store.ts`: `setDefaultAddress`, `removeAddress` and `updateProfile` look after an unclear answer
  (`readAfterUnclear`). `generation` protects one customer from another one's late answer. `changes` protects a new answer
  from an older read. This is state of the whole app, so it is in `core`, not in the page.
- `delivery-address/delivery-address.store.ts`: `save()` split from `saveAndChoose()`.
- `delivery-address/address-sheet.service.ts` and `.component.ts`: a purpose, `order` or `address-book`, passed as dialog data.
- `errors/app-error.ts`: `asAppError()`, for the `catch` blocks that need an `AppError` to show.

### `ui/`: used by more than one feature, and features may not import each other

- `person-form.component.ts` (was `onboarding-form.component.ts`): name, age and phone, for onboarding and "You". It knows no
  store: `person`, `busy` and `failure` go in, `saved` and `cancelled` come out.
- `sign-out-button.component.ts`: on "You", onboarding and the error page.
- `signed-out.component.ts`: what these three show once the session is over.
- `address-form-modal.component.ts`: deleted. The tray's sheet does its job.

### `features/` and `layout/`

- `profile/pages/profile.page.ts`, `profile/components/address-card.component.ts`, `remove-address-dialog.component.ts`: the
  page of board 63, one card, and the question before removing, which names the address.
- `onboarding/pages/onboarding.page.ts`, `auth/pages/profile-unavailable.page.ts`: the new look and the states below.
- `layout/header.component.ts`: no name and no "Sign out" any more (board 65).
- `layout/close-dialogs-after-session.ts`: closes an open sheet when its customer is gone.

### Tests

- `you.spec.ts` (was `profile.page.spec.ts`): tests 45 and 46 with the real routes, shell, pages and stores.
- `person-form.component.spec.ts`, `onboarding.page.spec.ts`, `header.component.spec.ts`,
  `customer-shell.session-restore.spec.ts`, `market-and-kitchen.spec.ts`, `tray.spec.ts`: the new places and words.
- `testing/customer-app.ts`: the fake server now really changes the default and removes addresses.
- `e2e/`: signs out through "You".

## 4. Tricky concepts and decisions

- **Repeatable or not.** `PUT` and `DELETE` can be sent twice without harm. `POST /addresses` can't. That is why adding has
  its own memory (`mustLook`): after a lost answer the next try reads before it writes.
- **"Saved, but we couldn't open your account".** Creating a profile and reading it are two requests. If the second fails,
  "Try again" repeats only the second. Creating again would be refused with `ProfileAlreadyExists`.
- **The form must survive its own request.** `refreshAfterCreation()` sets the store to `loading`. The old page then swapped
  the form for a spinner, and everything typed was gone after a failure. `loading` now ignores the page's own saving.
- **`linkedSignal` as "starts anew with every customer".** `editing`, `news` and the failures have the customer as their
  source. No code has to remember to clear them.
- **The API names no field.** `InvalidCustomerProfile` can mean the name, the age or the phone. The form checks the known rules
  at each field first. For the rest it names all three, because pointing at one would be a guess.
- **Sign out where "You" can't open.** With "Sign out" gone from the header, an account without a profile would have had no way
  out. So onboarding and the error page have the button too.
- **Focus.** "Make it the default" disappears when it worked. The focus then goes to the address, and after a removal to the
  heading, or a keyboard user would start again at the top. A quiet `role="status"` line says what happened.
- **A test that waited for real time.** The tray test had 100 ms to look before a timer rang. It now stops the clock, catches the
  timer of exactly 100 ms, and rings it itself.
- **Not done:** a shared "sheet on a phone, dialog on a wide screen" helper. Four places now choose this by hand. It belongs in
  `DialogService`, which the Delivery app uses too, so it is better done apart from this ticket.

## 5. Commit trail

1. `test(customer): You, addresses, onboarding and the way out (red)`: 50 of 56 new cases fail.
2. `test(customer): let the tray test decide …`: the flaky test. By mistake this commit also carries the removal of the old
   modal and the move of the onboarding form, so it and the next one don't build alone.
3. `test(e2e): find the name, the addresses and "Sign out" in You`.
4. `feat(customer): You, addresses and onboarding in the Otlob look`: green.
5. `test(customer): late answers, an ended session … (red)`: 7 cases from the code review fail. `test(e2e)`: the last old words.
6. `fix(customer): keep You true when an answer is late or lost …`: green again.

## 6. Self-check questions

1. Why does a lost answer to `DELETE` lead to a read, while a `400` doesn't?
2. What would go wrong if "You" used `saveAndChoose()` for a new address?
3. `generation` and `changes` both throw answers away. Which one stops what?
4. Why is `PersonFormComponent` in `ui/` and not in `features/onboarding`?
5. An account without a profile opens `/profile`. Which pages does it see, and how can it sign out?
