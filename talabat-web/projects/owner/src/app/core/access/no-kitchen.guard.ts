import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { hasOwnerAccess } from './has-owner-access';

/**
 * Opens `/no-kitchen` only while it is true. After a reload nobody knows yet whether an owner still has no kitchen, so
 * they go to the orders and the server is asked again. It can't loop with `ownerAccessGuard`: both ask the same question.
 */
export const noKitchenGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await hasOwnerAccess()) ? router.parseUrl('/orders') : true;
};
