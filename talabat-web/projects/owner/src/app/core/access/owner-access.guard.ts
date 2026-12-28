import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { hasOwnerAccess } from './has-owner-access';

/**
 * Lets an owner in and sends everyone else to `/no-kitchen` (specs/009 D8). That is also its answer for a signed-out
 * person, but `authGuard` ranks first and starts the sign-in.
 */
export const ownerAccessGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await hasOwnerAccess()) ? true : router.parseUrl('/no-kitchen');
};
