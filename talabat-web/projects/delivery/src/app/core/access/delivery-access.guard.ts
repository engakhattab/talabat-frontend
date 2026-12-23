import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

/** The Identity role that the Delivery API's agent endpoints require (backend `IdentityRoleNames.DeliveryAgent`). */
const DELIVERY_AGENT_ROLE = 'DeliveryAgent';

/**
 * The Delivery access guard (design D18): a person whose token carries no `DeliveryAgent` role is an applicant at
 * most; they see the true state of their Delivery Agent Application on `/application`. This is routing only: the
 * Delivery API still authorizes every call.
 *
 * The router starts all guards of a route together and only ranks their answers, so being listed after `authGuard`
 * does not mean the session is there (#58). This guard waits for the same memoised restore before it reads the role.
 * For a signed-out person it also answers `/application`, but `authGuard` ranks first and starts the sign-in.
 */
export const deliveryAccessGuard: CanActivateFn = async () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  await auth.initialize();
  return auth.user()?.roles.includes(DELIVERY_AGENT_ROLE) === true ? true : router.parseUrl('/application');
};
