import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AgentStatusApiService, ApplicantProfileApiService, DeliveriesApiService } from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, OIDC_ADAPTER, OidcAdapter } from '@talabat/core-auth';
import { NEVER, of } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';

/** Far more navigations than one visit needs; reaching it means the guards are redirecting in a circle. */
const NAVIGATION_LIMIT = 10;

/**
 * A sign-in that cannot start (#61): `Talabat.Identity` does not answer, so there is no page to redirect to. The
 * routes, the guards and `AuthStore` are real; only the Identity adapter and the generated client are doubles.
 */
describe('Delivery sign-in that cannot start', () => {
  let oidc: { [K in keyof OidcAdapter]: ReturnType<typeof vi.fn> };
  let router: Router;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    oidc = {
      initialize: vi.fn().mockResolvedValue(null),
      startSignIn: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
      completeSignInCallback: vi.fn(),
      startSignOut: vi.fn().mockResolvedValue(undefined),
      completeSignOutCallback: vi.fn().mockResolvedValue(undefined),
      clearSession: vi.fn().mockResolvedValue(undefined),
      setLifecycleHandlers: vi.fn(),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: OIDC_ADAPTER, useValue: oidc },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: DELIVERY_POLL_INTERVALS, useValue: { queuePollMs: 20_000, activeDeliveryPollMs: 10_000 } },
        { provide: ApplicantProfileApiService, useValue: { getDeliveryApplicantApplication: () => NEVER } },
        {
          provide: AgentStatusApiService,
          useValue: {
            getCurrentDeliveryAgentStatus: () => of({ status: 'Available' }),
            goOnline: vi.fn(),
            goOffline: vi.fn(),
          },
        },
        {
          provide: DeliveriesApiService,
          useValue: {
            getPendingDeliveries: () => of([]),
            getActiveDelivery: () => NEVER,
            getDeliveryHistory: () => of([]),
            assignDelivery: vi.fn(),
          },
        },
      ],
    });
    router = TestBed.inject(Router);
    breakRedirectLoops();
    harness = await RouterTestingHarness.create();
  });

  /** A guard loop can starve every timeout and hang the runner, so the limit swaps in one route with no guard. */
  function breakRedirectLoops(): void {
    let navigations = 0;
    router.events.subscribe((event) => {
      if (!(event instanceof NavigationStart)) return;
      navigations += 1;
      if (navigations === NAVIGATION_LIMIT) router.resetConfig([{ path: '**', children: [] }]);
    });
  }

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function heading(): string | undefined {
    return root().querySelector('main h1')?.textContent?.trim();
  }

  function buttonLabels(): string[] {
    return Array.from(root().querySelectorAll('button')).map((element) => element.textContent?.trim() ?? '');
  }

  it.each(['/queue', '/active', '/history', '/', '/application'])(
    'tries once from %s, then says that sign-in is not available and offers a retry',
    async (url) => {
      await open(url);

      expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith(url);
      expect(heading()).toBe('Sign-in is not available');
      expect(buttonLabels()).toEqual(['Try again']);
    },
  );
});
