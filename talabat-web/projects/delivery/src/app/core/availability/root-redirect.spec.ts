import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AgentStatusApiService,
  DeliveriesApiService,
  DeliveryAgentStatus,
  DeliveryAgentStatusResponse,
} from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { NEVER, Observable, of, throwError } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../config/delivery-poll-intervals';
import { DeliveryError } from '../errors/delivery-error';
import { DeliveryErrorCode } from '../errors/delivery-error-code';

/**
 * The Busy-aware root redirect through the real routes (design D18, seam 1; test catalogue T5 #33): `/` opens the
 * active delivery when the server says the agent is Busy, otherwise the queue. The generated clients are doubles.
 */
describe('Delivery root redirect', () => {
  let router: Router;
  let getStatus: ReturnType<typeof vi.fn<() => Observable<DeliveryAgentStatusResponse>>>;

  async function open(status: () => Observable<DeliveryAgentStatusResponse>): Promise<void> {
    getStatus = vi.fn(status);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes),
        {
          provide: AuthStore,
          useValue: {
            initialized: signal(true).asReadonly(),
            isAuthenticated: signal(true).asReadonly(),
            busy: signal(false).asReadonly(),
            user: signal({ subject: 'agent-1', displayName: 'Test Agent', roles: ['DeliveryAgent'] }).asReadonly(),
            error: signal(null).asReadonly(),
            initialize: vi.fn().mockResolvedValue(undefined),
            signIn: vi.fn().mockResolvedValue(undefined),
            signOut: vi.fn().mockResolvedValue(undefined),
          },
        },
        { provide: AUTH_APP_OPTIONS, useValue: DELIVERY_AUTH_OPTIONS },
        { provide: DELIVERY_POLL_INTERVALS, useValue: { queuePollMs: 20_000, activeDeliveryPollMs: 10_000 } },
        {
          provide: AgentStatusApiService,
          useValue: { getCurrentDeliveryAgentStatus: getStatus, goOnline: vi.fn(), goOffline: vi.fn() },
        },
        { provide: DeliveriesApiService, useValue: { getPendingDeliveries: () => NEVER, getActiveDelivery: () => NEVER, assignDelivery: vi.fn() } },
      ],
    });
    router = TestBed.inject(Router);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
  }

  it('opens the active delivery when the agent is Busy', async () => {
    await open(() => of({ status: 'Busy' }));

    expect(getStatus).toHaveBeenCalled();
    expect(router.url).toBe('/active');
  });

  it.each<DeliveryAgentStatus>(['Available', 'Offline', 'Suspended'])(
    'opens the queue when the agent is %s',
    async (status) => {
      await open(() => of({ status }));

      expect(getStatus).toHaveBeenCalled();
      expect(router.url).toBe('/queue');
    },
  );

  it('opens the queue when the Availability cannot be read', async () => {
    const failure: DeliveryError = { status: 0, code: DeliveryErrorCode.Unknown, title: 'Offline', isNetworkError: true };
    await open(() => throwError(() => failure));

    expect(router.url).toBe('/queue');
  });
});
