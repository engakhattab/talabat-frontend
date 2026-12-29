import { Route, Routes } from '@angular/router';
import { authGuard } from '@talabat/core-auth';

import { noKitchenGuard } from './core/access/no-kitchen.guard';
import { ownerAccessGuard } from './core/access/owner-access.guard';
import { signinUnavailableGuard } from './core/auth/signin-unavailable.guard';
import { menuAddress } from './core/page/menu-address';
import { AccessShellComponent } from './layout/access-shell.component';
import { OwnerShellComponent } from './layout/owner-shell.component';

type LoadComponent = NonNullable<Route['loadComponent']>;

/** One page outside the kitchen, in the narrow frame without navigation. */
function accessRoute(path: string, title: string, loadComponent: LoadComponent): Route {
  return { path, component: AccessShellComponent, children: [{ path: '', title: `${title} · Otlob Kitchen`, loadComponent }] };
}

function kitchenRoute(path: string, title: string, loadComponent: LoadComponent): Route {
  return { path, title: `${title} · Otlob Kitchen`, loadComponent };
}

/**
 * Owner routes (specs/009 D10). The two shells are the only eager components; every page is lazy-loaded.
 *
 * - Outside the kitchen: the Identity callbacks and `/signin-unavailable` are never behind `authGuard`, because it would
 *   start a second sign-in and loop (#61). `/no-kitchen` needs a signed-in person.
 * - The Owner shell is behind `authGuard`, then `ownerAccessGuard`, and asks for the kitchen by itself.
 */
export const routes: Routes = [
  accessRoute('signin-callback', 'Signing in', () =>
    import('./features/auth/signin-callback.page').then((m) => m.SigninCallbackPage),
  ),
  accessRoute('signout-callback', 'Signed out', () =>
    import('./features/auth/signout-callback.page').then((m) => m.SignoutCallbackPage),
  ),
  {
    ...accessRoute('signin-unavailable', 'Sign-in isn’t available', () =>
      import('./features/auth/signin-unavailable.page').then((m) => m.SigninUnavailablePage),
    ),
    canActivate: [signinUnavailableGuard],
  },
  {
    ...accessRoute('no-kitchen', 'No kitchen', () =>
      import('./features/auth/no-kitchen.page').then((m) => m.NoKitchenPage),
    ),
    canActivate: [authGuard, noKitchenGuard],
  },
  {
    path: '',
    component: OwnerShellComponent,
    canActivate: [authGuard, ownerAccessGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'orders' },
      kitchenRoute('orders', 'Orders', () => import('./features/orders/orders.page').then((m) => m.OrdersPage)),
      {
        matcher: menuAddress,
        title: 'Menu · Otlob Kitchen',
        loadComponent: () => import('./features/menu/menu.page').then((m) => m.MenuPage),
      },
      kitchenRoute('history', 'Past orders', () => import('./features/history/history.page').then((m) => m.HistoryPage)),
      kitchenRoute('hours', 'Hours', () => import('./features/hours/hours.page').then((m) => m.HoursPage)),
      kitchenRoute('**', 'Page not found', () => import('./features/not-found/not-found.page').then((m) => m.NotFoundPage)),
    ],
  },
];
