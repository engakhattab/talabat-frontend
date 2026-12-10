import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

/** The Identity role that the Delivery API's agent endpoints require (backend `IdentityRoleNames.DeliveryAgent`). */
const DELIVERY_AGENT_ROLE = 'DeliveryAgent';

/**
 * The Delivery access guard (design D18): runs after `authGuard`, so the person is signed in. A person whose token
 * carries no `DeliveryAgent` role is an applicant at most; they see the true state of their Delivery Agent
 * Application on `/application`. This is routing only: the Delivery API still authorizes every call.
 */
export const deliveryAccessGuard: CanActivateFn = () => {
  const auth = inject(AuthStore);
  const router = inject(Router);
  return auth.user()?.roles.includes(DELIVERY_AGENT_ROLE) === true ? true : router.parseUrl('/application');
};
