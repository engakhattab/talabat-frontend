import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/orders.page').then((m) => m.OrdersPage),
  },
  {
    path: ':orderId',
    data: { scene: 'order' },
    loadComponent: () =>
      import('./pages/order-details.page').then((m) => m.OrderDetailsPage),
  },
];
