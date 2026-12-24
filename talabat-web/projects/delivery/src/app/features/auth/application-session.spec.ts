import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { BASE_PATH } from '@talabat/api-delivery';
import {
  AUTH_APP_OPTIONS,
  AUTH_RUNTIME_CONFIG,
  authInterceptor,
  OIDC_ADAPTER,
  OidcAdapter,
  OidcSession,
} from '@talabat/core-auth';
import { AppConfig } from '@talabat/core-config';
import { correlationIdInterceptor, problemDetailsInterceptor } from '@talabat/core-http';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { deliveryErrorInterceptor } from '../../core/errors/delivery-error.interceptor';

/**
 * A 401 or 403 from the Delivery API on `/application`, through the real chain (test catalogue T4 #32): the real
 * routes and `AuthStore`, the generated client, the app's interceptors in the app's order, and only the Identity
 * adapter and the network faked. A 401 clears the session once and waits for the person; a 403 never sends them
 * back to Identity. Either way nothing starts a sign-in by itself, so there is no loop.
 */
describe('Delivery Agent Application session handling', () => {
  const deliveryApi = 'https://localhost:7225';
  const config: AppConfig = {
    identityAuthority: 'https://localhost:7237',
    apiBaseUrl: deliveryApi,
    clientId: 'talabat-delivery-spa',
    scopes: 'openid profile roles delivery.api offline_access',
  };
  const session: OidcSession = {
    accessToken: 'applicant-access-token',
    expired: false,
    user: { subject: 'applicant-1', displayName: 'Applicant', roles: [] },
    returnUrl: '/application',
  };

  let oidc: { [K in keyof OidcAdapter]: ReturnType<typeof vi.fn> };
  let httpTesting: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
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
          withInterceptors([
            correlationIdInterceptor,
            authInterceptor,
            deliveryErrorInterceptor,
            problemDetailsInterceptor,
          ]),
        ),
        provideHttpClientTesting(),
        { provide: BASE_PATH, useValue: deliveryApi },
        { provide: AUTH_RUNTIME_CONFIG, useValue: config },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: OIDC_ADAPTER, useValue: oidc },
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => httpTesting.verify());

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function buttonLabels(): string[] {
    return Array.from(root().querySelectorAll('main button')).map((element) => element.textContent?.trim() ?? '');
  }

  async function answerApplication(body: object | null, status: number): Promise<void> {
    await harness.navigateByUrl('/application');
    const request = httpTesting.expectOne(`${deliveryApi}/api/agent/me/application`);
    expect(request.request.headers.get('Authorization')).toBe('Bearer applicant-access-token');
    request.flush(body, { status, statusText: 'Error' });
    await harness.fixture.whenStable();
  }

  it('clears the session once on a 401 and waits for the person to sign in again', async () => {
    await answerApplication({ title: 'Unauthorized', status: 401 }, 401);

    expect(root().querySelector('main h1')?.textContent?.trim()).toBe('Your session has ended');
    expect(oidc.clearSession).toHaveBeenCalledOnce();
    expect(oidc.startSignIn).not.toHaveBeenCalled();
    expect(buttonLabels()).toEqual(['Sign in again']);

    root().querySelector<HTMLButtonElement>('main button')?.click();

    expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith('/queue');
  });

  it('shows access unavailable on a 403, keeps the session and never starts a sign-in', async () => {
    await answerApplication({ title: 'Forbidden', status: 403 }, 403);

    expect(root().querySelector('main h1')?.textContent?.trim()).toBe('Access unavailable');
    expect(buttonLabels()).toEqual(['Sign out']);
    expect(oidc.clearSession).not.toHaveBeenCalled();
    expect(oidc.startSignIn).not.toHaveBeenCalled();
  });
});
