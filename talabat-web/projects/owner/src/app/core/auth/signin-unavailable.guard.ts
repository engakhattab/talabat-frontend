import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

import { OWNER_AUTH_OPTIONS } from './owner-auth-options';

/**
 * Opens the sign-in-unavailable screen only while its message is true: a sign-in has just failed to start. After a
 * refresh or the Back button there is no such failure, so the person goes to the orders, where `authGuard` makes one
 * new attempt, or lets a signed-in owner in. It waits for the session restore, because only then is a failure known.
 *
 * This cannot loop with `authGuard` (#61): `AuthStore` records the failure before `authGuard` leaves for this screen.
 */
export const signinUnavailableGuard: CanActivateFn = async () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.initialize();
  const code = auth.error()?.code;
  const cannotStart = code === 'signin_failed' || code === 'initialization_failed';
  return cannotStart ? true : router.parseUrl(OWNER_AUTH_OPTIONS.fallbackUrl);
};
