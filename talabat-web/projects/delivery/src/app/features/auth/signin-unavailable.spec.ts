import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AgentStatusApiService, ApplicantProfileApiService, DeliveriesApiService } from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, OIDC_ADAPTER, OidcAdapter, OidcSession } from '@talabat/core-auth';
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
  const agent: OidcSession = {
    accessToken: 'agent-access-token',
    expired: false,
    user: { subject: 'agent-1', displayName: 'Test Agent', roles: ['DeliveryAgent'] },
    returnUrl: '/queue',
  };

  let oidc: { [K in keyof OidcAdapter]: ReturnType<typeof vi.fn> };
  let router: Router;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    oidc = {
      initialize: vi.fn().mockResolvedValue(null),
      startSignIn: vi.fn().mockRejectedValue(new TypeError('Failed to fetch')),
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

  async function pressTryAgain(): Promise<void> {
    const button = Array.from(root().querySelectorAll('button')).find((element) => element.textContent?.trim() === 'Try again');
    expect(button?.disabled).toBe(false);
    button?.click();
    await harness.fixture.whenStable();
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

  it('makes one attempt for each press of Try again, and stays on the screen while it keeps failing', async () => {
    await open('/queue');

    await pressTryAgain();
    expect(oidc.startSignIn).toHaveBeenCalledTimes(2);
    expect(heading()).toBe('Sign-in is not available');

    await pressTryAgain();
    expect(oidc.startSignIn).toHaveBeenCalledTimes(3);
    expect(oidc.startSignIn).toHaveBeenLastCalledWith('/queue');
    expect(heading()).toBe('Sign-in is not available');
  });

  it('takes no second press while an attempt is running', async () => {
    await open('/queue');
    oidc.startSignIn.mockReturnValue(new Promise<void>(() => undefined));

    await pressTryAgain();

    expect(root().querySelector('button')?.disabled).toBe(true);
    root().querySelector('button')?.click();
    expect(oidc.startSignIn).toHaveBeenCalledTimes(2);
  });

  it('shows the same screen when the session restore itself fails, and starts a sign-in only on Try again', async () => {
    oidc.initialize.mockRejectedValue(new Error('storage is blocked'));

    await open('/history');

    expect(heading()).toBe('Sign-in is not available');
    expect(oidc.startSignIn).not.toHaveBeenCalled();

    await pressTryAgain();
    expect(oidc.startSignIn).toHaveBeenCalledOnce();
  });

  describe('when the screen itself is opened, by a refresh or the Back button', () => {
    it('makes one new attempt, and comes back while Identity still does not answer', async () => {
      await open('/signin-unavailable');

      expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith('/queue');
      expect(heading()).toBe('Sign-in is not available');
    });

    it('goes to sign-in when Identity answers again', async () => {
      oidc.startSignIn.mockResolvedValue(undefined);

      await open('/signin-unavailable');

      expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith('/queue');
      expect(heading()).toBeUndefined();
    });

    it('takes a signed-in agent to the queue', async () => {
      oidc.initialize.mockResolvedValue(agent);

      await open('/signin-unavailable');

      expect(router.url).toBe('/queue');
      expect(heading()).toBe('You’re online');
      expect(oidc.startSignIn).not.toHaveBeenCalled();
    });
  });
});
