import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { AvailabilityStore } from './availability.store';

/**
 * The Busy-aware root redirect (design D18): `/` opens the active delivery when the server says the agent is Busy,
 * otherwise the queue. It always returns a `UrlTree`. An Availability that cannot be read goes to the queue, which
 * shows the error with Try again.
 */
export const availabilityHomeGuard: CanActivateFn = async () => {
  const availability = inject(AvailabilityStore);
  const router = inject(Router);
  await availability.refresh();
  const busy = availability.state() === 'loaded' && availability.status() === 'Busy';
  return router.parseUrl(busy ? '/active' : '/queue');
};
