import { Routes } from '@angular/router';

/** `scene` tells the shell that a page starts with its own picture, which the phone's header then lies on. */
export const routes: Routes = [
  {
    path: '',
    data: { scene: 'market' },
    loadComponent: () => import('./pages/restaurant-list.page').then((m) => m.RestaurantListPage),
  },
  {
    path: ':restaurantId',
    data: { scene: 'kitchen' },
    loadComponent: () => import('./pages/restaurant-menu.page').then((m) => m.RestaurantMenuPage),
  },
];
