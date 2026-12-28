import { TestBed } from '@angular/core/testing';
import { NavigationStart, Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AgentStatusApiService,
  ApplicantProfileApiService,
  DeliveriesApiService,
  DeliveryApplicantApplicationResponse,
} from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore, OIDC_ADAPTER, OidcAdapter, OidcSession } from '@talabat/core-auth';
import { NEVER, Observable, of, throwError } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';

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
  let getApplication: () => Observable<DeliveryApplicantApplicationResponse>;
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
    getApplication = () => NEVER;
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: OIDC_ADAPTER, useValue: oidc },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: DELIVERY_POLL_INTERVALS, useValue: { queuePollMs: 20_000, activeDeliveryPollMs: 10_000 } },
        { provide: ApplicantProfileApiService, useValue: { getDeliveryApplicantApplication: () => getApplication() } },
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

  /** The answers of Identity go through several promises, which no pending task announces. */
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    await harness.fixture.whenStable();
  }

  async function open(url: string): Promise<void> {
    await harness.navigateByUrl(url);
    await settle();
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function heading(): string | undefined {
    return root().querySelector('main h1')?.textContent?.trim();
  }

  async function press(label: string): Promise<void> {
    const button = Array.from(root().querySelectorAll('button')).find((element) => element.textContent?.trim() === label);
    expect(button?.disabled).toBe(false);
    button?.click();
    await settle();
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

    await press('Try again');
    expect(oidc.startSignIn).toHaveBeenCalledTimes(2);
    expect(heading()).toBe('Sign-in is not available');

    await press('Try again');
    expect(oidc.startSignIn).toHaveBeenCalledTimes(3);
    expect(oidc.startSignIn).toHaveBeenLastCalledWith('/queue');
    expect(heading()).toBe('Sign-in is not available');
  });

  it('takes no second press while an attempt is running', async () => {
    await open('/queue');
    oidc.startSignIn.mockReturnValue(new Promise<void>(() => undefined));

    await press('Try again');

    expect(root().querySelector('button')?.disabled).toBe(true);
    root().querySelector('button')?.click();
    expect(oidc.startSignIn).toHaveBeenCalledTimes(2);
  });

  it('shows the same screen when the session restore itself fails, and starts a sign-in only on Try again', async () => {
    oidc.initialize.mockRejectedValue(new Error('storage is blocked'));

    await open('/history');

    expect(heading()).toBe('Sign-in is not available');
    expect(oidc.startSignIn).not.toHaveBeenCalled();

    await press('Try again');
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

  describe('from a button on another page', () => {
    const sessionExpired: DeliveryError = {
      status: 401,
      code: DeliveryErrorCode.SessionExpired,
      title: 'Refused',
      isNetworkError: false,
    };

    /** A full page load: the session restore starts with the app, whatever the page (`provideAuthSessionRestore`). */
    async function startAppAt(url: string): Promise<void> {
      void TestBed.inject(AuthStore).initialize();
      await open(url);
    }

    it.each([
      ['a sign-in that was not completed', '/signin-callback', 'Try sign-in again'],
      ['a sign-out', '/signout-callback', 'Sign in'],
    ])('says so after %s, and Back leads to a button again', async (_name, url, label) => {
      oidc.completeSignInCallback.mockRejectedValue(new Error('state mismatch'));
      await startAppAt(url);

      await press(label);

      expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith('/queue');
      expect(router.url).toBe('/signin-unavailable');
      expect(heading()).toBe('Sign-in is not available');
      expect(buttonLabels()).toEqual(['Try again']);

      await open(url);
      expect(buttonLabels()).toEqual([label]);
    });

    it.each([
      ['an approved applicant', () => of({ applicationStatus: 'Approved' as const }), 'Continue'],
      ['an applicant whose session ended', () => throwError(() => sessionExpired), 'Sign in again'],
    ])('says so to %s', async (_name, answer, label) => {
      oidc.initialize.mockResolvedValue({ ...agent, user: { ...agent.user, roles: [] } });
      getApplication = answer;
      await startAppAt('/application');

      await press(label);

      expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith('/queue');
      expect(router.url).toBe('/signin-unavailable');
      expect(heading()).toBe('Sign-in is not available');
    });

    it('keeps the button when Back brings a failed sign-in out of the back/forward cache', async () => {
      oidc.completeSignInCallback.mockRejectedValue(new Error('state mismatch'));
      oidc.startSignIn.mockReturnValue(new Promise<void>(() => undefined));
      await startAppAt('/signin-callback');
      await press('Try sign-in again');

      window.dispatchEvent(new PageTransitionEvent('pageshow', { persisted: true }));
      await settle();

      expect(heading()).toBe('Sign-in was not completed');
      await press('Try sign-in again');
      expect(oidc.startSignIn).toHaveBeenCalledTimes(2);
    });
  });
});
