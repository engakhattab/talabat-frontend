import { Route } from '@angular/router';
import { of } from 'rxjs';

import { CAIRO_GRILL, openOwnerApp } from '../testing/open-owner-app';
import { routes } from './app.routes';

/** The Owner routes and shell through the real router (specs/009 D10, D11; test catalogue 12). */
describe('Owner routes and shell', () => {
  let app: Awaited<ReturnType<typeof openOwnerApp>>;

  beforeEach(async () => {
    localStorage.clear();
    app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]) });
  });

  const links = (): HTMLAnchorElement[] => Array.from(app.navigation()?.querySelectorAll('a') ?? []);
  const current = (): string[] =>
    links()
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.textContent.trim());

  it('has Orders, Menu, History and Hours in that order', async () => {
    await app.goTo('/');

    expect(app.router.url).toBe('/orders');
    expect(links().map((link) => [link.textContent.trim(), link.getAttribute('href')])).toEqual([
      ['Orders', '/orders'],
      ['Menu', '/menu'],
      ['History', '/history'],
      ['Hours', '/hours'],
    ]);
  });

  it.each([
    ['/orders', 'Orders', 'Orders'],
    ['/menu', 'Menu', 'Menu'],
    ['/history', 'History', 'Past orders'],
    ['/hours', 'Hours', 'Hours'],
  ])('opens %s with %s marked as the current page', async (url, item, title) => {
    await app.goTo(url);

    expect(app.heading()).toBe(title);
    expect(current()).toEqual([item]);
  });

  it('reads the kitchens once, not again on every page', async () => {
    await app.goTo('/orders');
    links()[1]?.click();
    await app.settle();

    expect(app.router.url).toBe('/menu');
    expect(current()).toEqual(['Menu']);
    expect(app.getMyRestaurants).toHaveBeenCalledOnce();
  });

  it('shows not-found inside the shell, with a way back to the orders', async () => {
    await app.goTo('/no-such-page');

    expect(app.heading()).toBe('Page not found');
    expect(app.root.querySelector('main')?.textContent).toContain('This page isn’t in the kitchen app.');
    expect(app.root.querySelector('main a[href="/orders"]')?.textContent.trim()).toBe('Back to orders');
    expect(current()).toEqual([]);
  });

  it('lazy-loads every page', () => {
    const leaves = (list: readonly Route[]): Route[] =>
      list.flatMap((route) => (route.children ? leaves(route.children) : route.redirectTo === undefined ? [route] : []));

    const pages = leaves(routes);
    expect(pages.length).toBeGreaterThanOrEqual(9);
    expect(pages.filter((route) => route.component || !route.loadComponent)).toEqual([]);
  });
});
