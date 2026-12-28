import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BASE_PATH } from '@talabat/api-owner';
import { AUTH_APP_OPTIONS, AUTH_RUNTIME_CONFIG, OIDC_ADAPTER, OidcAdapter, OidcSession, authInterceptor } from '@talabat/core-auth';
import { correlationIdInterceptor, problemDetailsInterceptor } from '@talabat/core-http';

import { CAIRO_GRILL, OWNER } from '../testing/open-owner-app';
import { routes } from './app.routes';
import { OWNER_AUTH_OPTIONS } from './core/auth/owner-auth-options';
import { OWNER_POLL_INTERVALS } from './core/config/owner-poll-intervals';
import { ownerErrorInterceptor } from './core/errors/owner-error.interceptor';

/**
 * The token, a 401 and a 403 through the real chain (specs/009 D7, D8; test catalogue 8): the real `AuthStore`, the
 * generated client and the app's interceptors in the app's order. Only Identity and the network are fakes.
 */
describe('Owner session', () => {
  const api = 'https://localhost:7410';
  const session: OidcSession = { accessToken: 'owner-access-token', expired: false, user: OWNER, returnUrl: '/orders' };

  let oidc: { [K in keyof OidcAdapter]: ReturnType<typeof vi.fn> };
  let network: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    localStorage.clear();
    oidc = {
      initialize: vi.fn().mockResolvedValue(session),
      startSignIn: vi.fn().mockResolvedValue(undefined),
      completeSignInCallback: vi.fn(),
      renew: vi.fn().mockResolvedValue(null),
      startSignOut: vi.fn().mockResolvedValue(undefined),
      completeSignOutCallback: vi.fn().mockResolvedValue(undefined),
      clearSession: vi.fn().mockResolvedValue(undefined),
      setLifecycleHandlers: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        provideHttpClient(
          withInterceptors([correlationIdInterceptor, authInterceptor, ownerErrorInterceptor, problemDetailsInterceptor]),
        ),
        provideHttpClientTesting(),
        { provide: BASE_PATH, useValue: api },
        {
          provide: AUTH_RUNTIME_CONFIG,
          useValue: { identityAuthority: 'https://localhost:7237', apiBaseUrl: api, clientId: 'talabat-owner-spa', scopes: 'openid' },
        },
        { provide: AUTH_APP_OPTIONS, useValue: OWNER_AUTH_OPTIONS },
        { provide: OIDC_ADAPTER, useValue: oidc },
        { provide: OWNER_POLL_INTERVALS, useValue: { ordersPollMs: 10_000, restaurantPollMs: 60_000 } },
      ],
    });
    network = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => network.verify());

  const root = (): HTMLElement => harness.fixture.nativeElement as HTMLElement;

  async function answerRestaurants(body: object | null, status = 200): Promise<void> {
    await harness.navigateByUrl('/orders');
    const request = network.expectOne(`${api}/api/owner/restaurants`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer owner-access-token');
    request.flush(body, { status, statusText: 'Answer' });
    await harness.fixture.whenStable();
  }

  /** The board's own read, the first call after the kitchens. */
  function activeOrders(): TestRequest {
    const request = network.expectOne(`${api}/api/owner/restaurants/1/orders/active`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer owner-access-token');
    return request;
  }

  it('sends the token to the Owner API and nowhere else', async () => {
    await answerRestaurants([CAIRO_GRILL]);
    activeOrders().flush([]);
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
    const http = TestBed.inject(HttpClient);

    for (const url of [
      `${api}/api/ownerx`,
      `${api}/api/me/profile`,
      `${api}/health`,
      'https://localhost:7225/api/owner/restaurants',
      'https://localhost:7237/api/owner/restaurants',
      'https://localhost:7410.evil.example/api/owner/restaurants',
      '/api/ownerx',
    ]) {
      http.get(url).subscribe();
      const request = network.expectOne(url);
      expect(request.request.headers.has('Authorization'), url).toBe(false);
      request.flush({});
    }
  });

  it('leads from a 403 to the no-kitchen page and keeps the session', async () => {
    await answerRestaurants({ title: 'Forbidden', status: 403 }, 403);

    expect(TestBed.inject(Router).url).toBe('/no-kitchen');
    expect(root().querySelector('h1')?.textContent).toContain('No kitchen on this account');
    expect(oidc.clearSession).not.toHaveBeenCalled();
    expect(oidc.startSignIn).not.toHaveBeenCalled();
  });

  it('leads from a 403 of any later call to the same page', async () => {
    await answerRestaurants([CAIRO_GRILL]);

    activeOrders().flush({ title: 'Forbidden' }, { status: 403, statusText: 'Forbidden' });
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/no-kitchen');
  });

  it('offers a new sign-in after a 401 of a later call, too', async () => {
    await answerRestaurants([CAIRO_GRILL]);

    activeOrders().flush({ title: 'Unauthorized' }, { status: 401, statusText: 'Unauthorized' });
    await harness.fixture.whenStable();

    expect(root().textContent).toContain('Your session has ended');
    expect(oidc.startSignIn).not.toHaveBeenCalled();
  });

  it('clears the session once on a 401 and waits for the person to sign in again', async () => {
    await answerRestaurants({ title: 'Unauthorized', status: 401 }, 401);

    expect(root().textContent).toContain('Your session has ended');
    expect(oidc.clearSession).toHaveBeenCalledOnce();
    expect(oidc.startSignIn).not.toHaveBeenCalled();

    Array.from(root().querySelectorAll('button')).find((button) => button.textContent.trim() === 'Sign in again')?.click();
    expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith('/orders');
  });
});
