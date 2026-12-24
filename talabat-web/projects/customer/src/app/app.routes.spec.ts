import { BreakpointObserver } from '@angular/cdk/layout';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { signal } from '@angular/core';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { APP_CONFIG } from '@talabat/core-config';
import { CatalogApiService, RestaurantOpenState } from '@talabat/api-customer';
import { of } from 'rxjs';

import { routes } from './app.routes';
import { CUSTOMER_AUTH_OPTIONS } from './core/auth/customer-auth-options';
import { CUSTOMER_POLL_INTERVALS } from './core/config/customer-poll-intervals';
import { ProfileStore } from './core/profile/profile.store';
import { HeaderComponent } from './layout/header.component';
import { RestaurantCardComponent } from './features/catalog/components/restaurant-card.component';
import { CartStore } from './core/cart/cart.store';

describe('Routing and Navigation Architecture', () => {
  let router: Router;
  let harness: RouterTestingHarness;

  const mockCatalogApi = {
    getRestaurants: vi.fn().mockReturnValue(of({ items: [], page: 1, pageSize: 20, totalCount: 0 })),
    getRestaurantMenu: vi.fn().mockReturnValue(
      of({
        restaurantId: 1,
        restaurantName: 'Test',
        products: [],
        description: 'Test description',
        imageUrl: null,
        isOpen: true,
        opensAt: '10:00:00',
        closesAt: '23:00:00',
        openState: RestaurantOpenState.Open,
      }),
    ),
  };

  const mockProfileStore = {
    state: signal('loaded').asReadonly(),
    profile: signal({ fullName: 'Test User', age: 25, phoneNumber: null, id: 1, addresses: [] }).asReadonly(),
    hasProfile: signal(true).asReadonly(),
    isMissing: signal(false).asReadonly(),
    canRetry: signal(false).asReadonly(),
    error: signal(null).asReadonly(),
    ensureLoaded: vi.fn().mockResolvedValue({ kind: 'loaded', profile: { fullName: 'Test User', age: 25, phoneNumber: null, id: 1, addresses: [] } }),
    refreshAfterCreation: vi.fn().mockResolvedValue({ kind: 'loaded' }),
    reset: vi.fn(),
    retry: vi.fn(),
  };

  const mockAuthStore = {
    initialized: signal(true).asReadonly(),
    isAuthenticated: signal(true).asReadonly(),
    busy: signal(false).asReadonly(),
    user: signal({ subject: 'auth0|1', displayName: 'Test User', roles: [] }).asReadonly(),
    error: signal(null).asReadonly(),
    initialize: vi.fn().mockResolvedValue(undefined),
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
  };

  const mockCartStore = {
    status: signal('loaded').asReadonly(),
    cart: signal(null).asReadonly(),
    items: signal([]).asReadonly(),
    isEmpty: signal(true).asReadonly(),
    total: signal(null).asReadonly(),
    totalItemCount: signal(0).asReadonly(),
    error: signal(null).asReadonly(),
    notice: signal(null).asReadonly(),
    isMutating: signal(false).asReadonly(),
    isReading: signal(false).asReadonly(),
    outdated: signal(false).asReadonly(),
    locked: signal(false).asReadonly(),
    restaurantId: signal(null).asReadonly(),
    dismissNotice: vi.fn(),
    readAgain: vi.fn().mockResolvedValue(true),
    loadCart: vi.fn().mockResolvedValue(undefined),
    reload: vi.fn().mockResolvedValue(undefined),
    updateQuantity: vi.fn().mockResolvedValue(undefined),
    removeItem: vi.fn().mockResolvedValue(undefined),
    clearCart: vi.fn().mockResolvedValue(undefined),
  };

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: CatalogApiService, useValue: mockCatalogApi },
        {
          provide: APP_CONFIG,
          useValue: {
            identityAuthority: 'https://identity.example.test',
            apiBaseUrl: 'https://api.example.test',
            clientId: 'customer-spa',
            scopes: 'openid profile',
          },
        },
        { provide: CUSTOMER_POLL_INTERVALS, useValue: { orderStatusPollMs: 10000, orderListPollMs: 20000 } },
        { provide: ProfileStore, useValue: mockProfileStore },
        { provide: AuthStore, useValue: mockAuthStore },
        { provide: AUTH_APP_OPTIONS, useValue: CUSTOMER_AUTH_OPTIONS },
        { provide: CartStore, useValue: mockCartStore },
        // Wide viewport (>= 768px): the header shows its full navigation (design D5).
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: true, breakpoints: {} }) } },
      ],
    });

    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
  });

  it('navigates to /restaurants as the root landing page', async () => {
    await harness.navigateByUrl('/');
    expect(router.url).toBe('/restaurants');
  });

  it('navigates to canonical /cart page when authenticated with profile', async () => {
    await harness.navigateByUrl('/cart');
    expect(router.url).toBe('/cart');
    expect(harness.routeNativeElement?.querySelector('tal-tray-page')).toBeTruthy();
  });

  it('navigates to canonical /profile page when authenticated', async () => {
    await harness.navigateByUrl('/profile');
    expect(router.url).toBe('/profile');
    expect(harness.routeNativeElement?.querySelector('tal-profile-page')).toBeTruthy();
  });

  it('navigates to canonical /orders page when authenticated', async () => {
    await harness.navigateByUrl('/orders');
    expect(router.url).toBe('/orders');
    expect(harness.routeNativeElement?.querySelector('tal-orders-page')).toBeTruthy();
  });

  it('renders wildcard page for unknown paths like /some-unknown-path', async () => {
    await harness.navigateByUrl('/some-unknown-path');
    expect(router.url).toBe('/some-unknown-path');
    expect(harness.routeNativeElement?.querySelector('tal-not-found-page')).toBeTruthy();
  });

  it('Header component renders absolute routerLinks for Restaurants, Profile, and Orders', () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>;
    const hrefs = Array.from(links).map((l) => l.getAttribute('href'));

    expect(hrefs).toContain('/restaurants');
    expect(hrefs).toContain('/profile');
    expect(hrefs).toContain('/orders');
  });

  it('Header component renders the tray button as an absolute routerLink for /cart', () => {
    const fixture = TestBed.createComponent(HeaderComponent);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).querySelector('a[href="/cart"]')).toBeTruthy();
  });

  it('RestaurantCard component renders link to absolute /restaurants/:restaurantId', () => {
    const fixture = TestBed.createComponent(RestaurantCardComponent);
    fixture.componentRef.setInput('restaurant', {
      id: 42,
      name: 'Cairo Grill',
      description: 'Test',
      imageUrl: null,
      isActive: true,
      opensAt: '10:00:00',
      closesAt: '23:00:00',
      openState: RestaurantOpenState.Open,
    });
    fixture.detectChanges();

    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('/restaurants/42');
  });
});
