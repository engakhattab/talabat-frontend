import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AgentStatusApiService, ApplicantProfileApiService, DeliveriesApiService } from '@talabat/api-delivery';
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

  let finishRestore: (restored: OidcSession | null) => void;
  let oidc: { [K in keyof OidcAdapter]: ReturnType<typeof vi.fn> };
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

  async function setUp(): Promise<void> {
    const restore = new Promise<OidcSession | null>((resolve) => {
      finishRestore = resolve;
    });
    oidc = {
      initialize: vi.fn().mockReturnValue(restore),
      startSignIn: vi.fn().mockResolvedValue(undefined),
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
    harness = await RouterTestingHarness.create();
  }

  /** Opens `url` as a refresh does: every guard has started, and the restore answers only afterwards. */
  async function refresh(url: string, restored: OidcSession | null): Promise<void> {
    const navigation = harness.navigateByUrl(url);
    await new Promise((resolve) => setTimeout(resolve));
    expect(oidc.initialize).toHaveBeenCalledOnce();
    finishRestore(restored);
    await navigation;
  }

  it.each(['/queue', '/active', '/history'])('keeps a Delivery Agent on %s', async (url) => {
    await setUp();

    await refresh(url, agent);

    expect(router.url).toBe(url);
    expect(oidc.startSignIn).not.toHaveBeenCalled();
  });
});
