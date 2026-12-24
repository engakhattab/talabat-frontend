import { effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { filter } from 'rxjs';

import { RememberedDishStore } from './remembered-dish.store';

/** Where a customer passes on the way back from signing in, before reaching the kitchen. */
const ON_THE_WAY = ['/onboarding', '/profile-unavailable'];

/**
 * Forgets the remembered dish as soon as the trip it was kept for is over: the guest came back without signing in, or
 * signed in and landed somewhere else. Otherwise a sign-in from another page, much later, would put a forgotten dish
 * on the tray. The shell calls it once, so it watches every page. Call it in an injection context.
 */
export function forgetAbandonedDish(): void {
  const auth = inject(AuthStore);
  const router = inject(Router);
  const dish = inject(RememberedDishStore);
  const landed = toSignal(router.events.pipe(filter((event) => event instanceof NavigationEnd)));

  effect(() => {
    const url = landed()?.urlAfterRedirects;
    if (url === undefined || !auth.initialized()) return;

    const signedIn = auth.isAuthenticated();
    untracked(() => {
      const remembered = dish.peek();
      const path = url.split(/[?#]/, 1)[0] ?? '';
      const expected = remembered !== null && [`/restaurants/${remembered.restaurantId}`, ...ON_THE_WAY].includes(path);
      if (!signedIn || !expected) dish.forget();
    });
  });
}
