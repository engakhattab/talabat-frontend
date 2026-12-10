import { Routes } from '@angular/router';

import { DeliveryShellComponent } from './layout/delivery-shell.component';

/**
 * Delivery routes (design D18). The shell is the only eager component; every feature page is lazy-loaded.
 * The access guards (T4), the Busy-aware root redirect (T5) and the sign-in callback (T4) are added later.
 */
export const routes: Routes = [
  {
    path: '',
    component: DeliveryShellComponent,
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'queue' },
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
