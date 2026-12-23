import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Route, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AgentStatusApiService, DeliveriesApiService } from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { NEVER, of } from 'rxjs';

import { routes } from './app.routes';
import { DELIVERY_AUTH_OPTIONS } from './core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from './core/config/delivery-poll-intervals';

/**
 * The Delivery routes and shell through the real router (design seam 1; test catalogue T3 #18, #19, #20).
 * The signed-in user holds the agent role, so the T4 guards let every screen through; the shell is the subject.
 */
describe('Delivery routes and shell', () => {
  let router: Router;
  let harness: RouterTestingHarness;

  const authStore = {
    initialized: signal(true).asReadonly(),
    isAuthenticated: signal(true).asReadonly(),
    busy: signal(false).asReadonly(),
    user: signal({ subject: 'agent-1', displayName: 'Test Agent', roles: ['DeliveryAgent'] }).asReadonly(),
    error: signal(null).asReadonly(),
    initialize: vi.fn().mockResolvedValue(undefined),
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: AuthStore, useValue: authStore },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        // The queue and the root redirect read the server (T5): an Available agent with an empty queue.
        { provide: DELIVERY_POLL_INTERVALS, useValue: { queuePollMs: 20_000, activeDeliveryPollMs: 10_000 } },
        {
          provide: AgentStatusApiService,
          useValue: { getCurrentDeliveryAgentStatus: () => of({ status: 'Available' }), goOnline: vi.fn(), goOffline: vi.fn() },
        },
        { provide: DeliveriesApiService, useValue: { getPendingDeliveries: () => of([]), getActiveDelivery: () => NEVER, getDeliveryHistory: () => of([]), assignDelivery: vi.fn() } },
      ],
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function bottomNavLinks(): HTMLAnchorElement[] {
    const nav = root().querySelector('nav[aria-label="Main navigation"]');
    return Array.from(nav?.querySelectorAll('a') ?? []);
  }

  function currentTab(): string[] {
    return bottomNavLinks()
      .filter((link) => link.getAttribute('aria-current') === 'page')
      .map((link) => link.textContent?.trim() ?? '');
  }

  it('sends the root URL to the queue', async () => {
    await harness.navigateByUrl('/');

    expect(router.url).toBe('/queue');
  });

  it('shows the bottom navigation with Work, Delivery and History in that order', async () => {
    await harness.navigateByUrl('/queue');

    const links = bottomNavLinks();
    expect(links.map((link) => link.textContent?.trim())).toEqual(['Work', 'Delivery', 'History']);
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/queue', '/active', '/history']);
  });

  it.each([
    ['/queue', 'Work', 'Queue'],
    ['/active', 'Delivery', 'Active delivery'],
    ['/history', 'History', 'Your deliveries'],
  ])('renders %s inside the shell with the %s tab marked as current', async (url, tab, heading) => {
    await harness.navigateByUrl(url);

    expect(router.url).toBe(url);
    expect(root().querySelector('main h1')?.textContent?.trim()).toBe(heading);
    expect(currentTab()).toEqual([tab]);
  });

  it('moves the current-tab mark when the agent taps another tab', async () => {
    await harness.navigateByUrl('/queue');

    bottomNavLinks()[2]?.click();
    await harness.fixture.whenStable();

    expect(router.url).toBe('/history');
    expect(currentTab()).toEqual(['History']);
  });

  it('shows not-found for an unknown route, inside the shell, with a way back to the queue', async () => {
    await harness.navigateByUrl('/no-such-page');

    expect(router.url).toBe('/no-such-page');
    expect(root().querySelector('main')?.textContent).toContain('Page not found');
    const back = Array.from(root().querySelectorAll('main a')).find((link) => link.getAttribute('href') === '/queue');
    expect(back?.textContent?.trim()).toBe('Back to the queue');
    expect(currentTab()).toEqual([]);
  });

  it('lazy-loads every feature route', () => {
    function eagerRoutes(list: readonly Route[], parent = ''): string[] {
      return list.flatMap((route) => {
        const path = `${parent}/${route.path ?? ''}`;
        const eager = route.component !== undefined && route.children === undefined ? [path] : [];
        return [...eager, ...eagerRoutes(route.children ?? [], path)];
      });
    }
    function featureRoutes(list: readonly Route[]): Route[] {
      return list.flatMap((route) => [
        ...(route.redirectTo === undefined && route.children === undefined ? [route] : []),
        ...featureRoutes(route.children ?? []),
      ]);
    }

    expect(eagerRoutes(routes)).toEqual([]);
    const features = featureRoutes(routes);
    expect(features.map((route) => route.path)).toEqual(expect.arrayContaining(['queue', 'active', 'history', '**']));
    expect(features.filter((route) => !route.loadComponent && !route.loadChildren)).toEqual([]);
  });
});
