import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AgentStatusApiService,
  DeliveriesApiService,
  DeliveryAgentStatusResponse,
  DeliveryHistoryResponse,
} from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { NEVER, Observable, of, throwError } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryError, DeliveryErrorCode } from '../../core/errors/delivery-error';

type HistoryRead = () => Observable<DeliveryHistoryResponse[]>;

/**
 * The history screen through the real routes (design D19; seams in the T7 notes; test catalogue T7 #62–#66). The
 * generated `DeliveriesApiService` returns what `GET /api/agent/deliveries/history` would, already mapped to the app's
 * typed `DeliveryError`; the auth store is a double for a signed-in agent.
 */
describe('History screen', () => {
  let harness: RouterTestingHarness;
  let deliveriesApi: {
    getDeliveryHistory: ReturnType<typeof vi.fn<HistoryRead>>;
    getPendingDeliveries: () => Observable<never[]>;
    getActiveDelivery: () => Observable<never>;
    assignDelivery: ReturnType<typeof vi.fn>;
  };

  const delivered: DeliveryHistoryResponse = {
    id: 31,
    orderId: 501,
    restaurantId: 7,
    status: 'Delivered',
    street: 'Maarouf Street',
    city: 'Cairo',
    buildingNumber: '16',
    floor: '3',
    assignedAt: '2026-12-10T08:30:00Z',
    deliveredAt: '2026-12-10T09:05:00Z',
    reasonCode: null,
  };

  const networkFailure: DeliveryError = {
    status: 0,
    code: DeliveryErrorCode.Unknown,
    title: 'Network error',
    isNetworkError: true,
  };

  /** Each element answers one history read, in order; the last one answers every read after it. */
  function historyReads(...answers: (DeliveryHistoryResponse[] | DeliveryError | 'pending')[]): HistoryRead {
    let call = 0;
    return () => {
      const answer = answers[Math.min(call, answers.length - 1)];
      call += 1;
      if (answer === undefined) throw new Error('historyReads needs at least one answer');
      if (answer === 'pending') return NEVER;
      return Array.isArray(answer) ? of(answer) : throwError(() => answer);
    };
  }

  async function open(read: HistoryRead, url = '/history'): Promise<void> {
    deliveriesApi = {
      getDeliveryHistory: vi.fn(read),
      getPendingDeliveries: () => of([]),
      getActiveDelivery: () => NEVER,
      assignDelivery: vi.fn(),
    };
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
          useValue: {
            getCurrentDeliveryAgentStatus: () => of<DeliveryAgentStatusResponse>({ status: 'Available' }),
            goOnline: () => of(undefined),
            goOffline: () => of(undefined),
          },
        },
        { provide: DeliveriesApiService, useValue: deliveriesApi },
      ],
    });
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    await harness.fixture.whenStable();
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function screen(): HTMLElement {
    const section = root().querySelector<HTMLElement>('[data-testid="history"]');
    if (!section) throw new Error('the history section is not rendered');
    return section;
  }

  function records(): HTMLElement[] {
    return Array.from(root().querySelectorAll<HTMLElement>('[data-testid="history-record"]'));
  }

  function button(label: string): HTMLButtonElement | undefined {
    return Array.from(root().querySelectorAll<HTMLButtonElement>('button')).find(
      (element) => element.textContent?.trim() === label,
    );
  }

  describe('#62 states', () => {
    it('shows a loading state while the history is being read', async () => {
      await open(historyReads('pending'));

      expect(screen().querySelector('[role="status"]')?.textContent).toContain('Loading your deliveries');
      expect(records()).toHaveLength(0);
    });

    it('shows a retryable error, and Try again reads the history again', async () => {
      await open(historyReads(networkFailure, [delivered]));

      expect(screen().textContent).toContain('We could not load your deliveries');
      expect(records()).toHaveLength(0);

      button('Try again')?.click();
      await harness.fixture.whenStable();

      expect(deliveriesApi.getDeliveryHistory).toHaveBeenCalledTimes(2);
      expect(records()).toHaveLength(1);
      expect(screen().textContent).not.toContain('We could not load your deliveries');
    });

    it('shows an empty state when the agent has no deliveries', async () => {
      await open(historyReads([]));

      expect(screen().textContent).toContain('No deliveries yet');
      expect(records()).toHaveLength(0);
    });

    it('lists every record in the order the API returns it, with no client filter', async () => {
      const cancelled: DeliveryHistoryResponse = { ...delivered, id: 30, orderId: 500, status: 'Cancelled' };
      const active: DeliveryHistoryResponse = { ...delivered, id: 32, orderId: 502, status: 'PickedUp' };
      await open(historyReads([active, delivered, cancelled]));

      expect(records().map((record) => record.getAttribute('data-delivery-id'))).toEqual(['32', '31', '30']);
    });
  });
});

