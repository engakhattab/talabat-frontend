import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AgentStatusApiService,
  ApplicantProfileApiService,
  DeliveriesApiService,
  DeliveryAgentStatus,
} from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, OIDC_ADAPTER, OidcAdapter, OidcSession } from '@talabat/core-auth';
import { NEVER, of } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../config/delivery-poll-intervals';

/**
 * A browser refresh on an agent screen (#58): the tokens were only in memory, so the session is restored silently
 * while the router already runs the guards. The routes, both guards and `AuthStore` are real; only the Identity
 * adapter and the generated client are doubles. Each test decides when the restore answers, and with what.
 */
describe('Delivery access while the session is being restored', () => {
  const agent = session('agent-1', ['DeliveryAgent']);
  const applicant = session('applicant-1', []);

  let finishRestore: (restored: OidcSession | null) => void;
  let oidc: { [K in keyof OidcAdapter]: ReturnType<typeof vi.fn> };
  let getStatus: ReturnType<typeof vi.fn>;
  let router: Router;
  let harness: RouterTestingHarness;

  function session(subject: string, roles: readonly string[]): OidcSession {
    return {
      accessToken: `${subject}-access-token`,
      expired: false,
      user: { subject, displayName: subject, roles },
      returnUrl: '/queue',
    };
  }

  async function setUp(status: DeliveryAgentStatus = 'Available'): Promise<void> {
    const restore = new Promise<OidcSession | null>((resolve) => {
      finishRestore = resolve;
    });
    oidc = {
      initialize: vi.fn().mockReturnValue(restore),
      startSignIn: vi.fn().mockResolvedValue(undefined),
      completeSignInCallback: vi.fn(),
      renew: vi.fn().mockResolvedValue(null),
      startSignOut: vi.fn().mockResolvedValue(undefined),
      completeSignOutCallback: vi.fn().mockResolvedValue(undefined),
      clearSession: vi.fn().mockResolvedValue(undefined),
      setLifecycleHandlers: vi.fn(),
    };
    getStatus = vi.fn(() => of({ status }));
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        { provide: OIDC_ADAPTER, useValue: oidc },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: DELIVERY_POLL_INTERVALS, useValue: { queuePollMs: 20_000, activeDeliveryPollMs: 10_000 } },
        { provide: ApplicantProfileApiService, useValue: { getDeliveryApplicantApplication: () => NEVER } },
        {
          provide: AgentStatusApiService,
          useValue: { getCurrentDeliveryAgentStatus: getStatus, goOnline: vi.fn(), goOffline: vi.fn() },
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
    harness = await RouterTestingHarness.create();
  }

  /** Opens `url` as a refresh does: every guard has started, and the restore answers only afterwards. */
  async function refresh(url: string, restored: OidcSession | null): Promise<void> {
    const navigation = harness.navigateByUrl(url);
    await new Promise((resolve) => setTimeout(resolve));
    expect(oidc.initialize).toHaveBeenCalledOnce();
    // No agent endpoint is read without a session, so the root redirect cannot decide too early either.
    expect(getStatus).not.toHaveBeenCalled();
    finishRestore(restored);
    await navigation;
  }

  it.each(['/queue', '/active', '/history'])('keeps a Delivery Agent on %s', async (url) => {
    await setUp();

    await refresh(url, agent);

    expect(router.url).toBe(url);
    expect(oidc.startSignIn).not.toHaveBeenCalled();
  });

  it.each<[DeliveryAgentStatus, string]>([
    ['Busy', '/active'],
    ['Available', '/queue'],
  ])('sends a Delivery Agent who is %s from / to %s', async (status, target) => {
    await setUp(status);

    await refresh('/', agent);

    expect(router.url).toBe(target);
    expect(getStatus).toHaveBeenCalled();
  });

  it.each(['/queue', '/active', '/history', '/'])(
    'sends a signed-in person without the agent role from %s to their application',
    async (url) => {
      await setUp();

      await refresh(url, applicant);

      expect(router.url).toBe('/application');
      expect(getStatus).not.toHaveBeenCalled();
      expect(oidc.startSignIn).not.toHaveBeenCalled();
    },
  );

  it.each(['/queue', '/active', '/history'])(
    'sends a signed-out person from %s to sign in, not to /application',
    async (url) => {
      await setUp();

      await refresh(url, null);

      expect(oidc.startSignIn).toHaveBeenCalledExactlyOnceWith(url);
      expect(router.url).not.toBe('/application');
    },
  );
});
