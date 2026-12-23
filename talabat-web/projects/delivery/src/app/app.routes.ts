import { Route, Routes } from '@angular/router';
import { authGuard } from '@talabat/core-auth';

import { deliveryAccessGuard } from './core/access/delivery-access.guard';
import { signinUnavailableGuard } from './core/auth/signin-unavailable.guard';
import { availabilityHomeGuard } from './core/availability/availability-home.guard';
import { AccessShellComponent } from './layout/access-shell.component';
import { DeliveryShellComponent } from './layout/delivery-shell.component';

type LoadComponent = NonNullable<Route['loadComponent']>;

/** One screen inside the access shell (no bottom navigation); `signOut` puts Sign out in the shell's bar. */
function accessRoute(path: string, title: string, loadComponent: LoadComponent, signOut = false): Route {
  return { path, component: AccessShellComponent, data: { signOut }, children: [{ path: '', title, loadComponent }] };
}

/**
 * Delivery routes (design D18). The two shells are the only eager components; every page is lazy-loaded.
 *
 * - The access shell holds the sign-in/sign-out callbacks (never guarded: a guard there would start a second
 *   sign-in and loop), `/signin-unavailable`, where `authGuard` leaves for when sign-in cannot start (never behind
 *   `authGuard`, for the same reason, #61), and `/application`, which needs a signed-in person but not the agent role.
 * - The Delivery shell holds the agent's screens behind `authGuard`, then `deliveryAccessGuard`, which sends a
 *   person without the agent role to `/application`. Its root path is the Busy-aware redirect (`/active` when the
 *   server says Busy, otherwise `/queue`).
 */
export const routes: Routes = [
  accessRoute('signin-callback', 'Signing in · Talabat Agent', () =>
    import('./features/auth/signin-callback.page').then((m) => m.SigninCallbackPage),
  ),
  accessRoute('signout-callback', 'Signed out · Talabat Agent', () =>
    import('./features/auth/signout-callback.page').then((m) => m.SignoutCallbackPage),
  ),
  {
    ...accessRoute('signin-unavailable', 'Sign-in is not available · Talabat Agent', () =>
      import('./features/auth/signin-unavailable.page').then((m) => m.SigninUnavailablePage),
    ),
    canActivate: [signinUnavailableGuard],
  },
  {
    ...accessRoute('application', 'Your application · Talabat Agent', () =>
      import('./features/auth/application.page').then((m) => m.ApplicationPage),
      true,
    ),
    canActivate: [authGuard],
  },
  {
    path: '',
    component: DeliveryShellComponent,
    canActivate: [authGuard, deliveryAccessGuard],
    children: [
      // Busy-aware root redirect (D18): the guard always returns a UrlTree, so the empty children never render.
      { path: '', pathMatch: 'full', canActivate: [availabilityHomeGuard], children: [] },
      {
        path: 'queue',
        title: 'Queue · Talabat Agent',
        loadComponent: () => import('./features/queue/queue.page').then((m) => m.QueuePage),
      },
      {
        path: 'active',
        title: 'Active delivery · Talabat Agent',
        loadComponent: () =>
          import('./features/active-delivery/active-delivery.page').then((m) => m.ActiveDeliveryPage),
      },
      {
        path: 'history',
        title: 'Your deliveries · Talabat Agent',
        loadComponent: () => import('./features/history/history.page').then((m) => m.HistoryPage),
      },
      {
        path: '**',
        title: 'Page not found · Talabat Agent',
        loadComponent: () => import('./features/not-found/not-found.page').then((m) => m.NotFoundPage),
      },
    ],
  },
];
