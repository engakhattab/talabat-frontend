import { inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';

import { OwnerAccessStore } from './owner-access.store';

/** The Identity role the Owner API requires (backend `IdentityRoleNames.RestaurantOwner`). */
const RESTAURANT_OWNER_ROLE = 'RestaurantOwner';

/**
 * Whether this account may open the kitchen pages (specs/009 D8): it has the role, and the server hasn't refused it.
 * Call it in an injection context. This is routing only: the Owner API authorizes every call.
 *
 * The router starts all guards of a route together, so a guard listed after `authGuard` can't rely on the session being
 * there (#58). This waits for the same restore before it reads the role.
 */
export async function hasOwnerAccess(): Promise<boolean> {
  const auth = inject(AuthStore);
  const access = inject(OwnerAccessStore);
  await auth.initialize();
  return auth.user()?.roles.includes(RESTAURANT_OWNER_ROLE) === true && !access.refused();
}
