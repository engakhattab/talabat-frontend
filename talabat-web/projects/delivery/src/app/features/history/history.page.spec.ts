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
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';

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

  describe('#63 record content', () => {
    function part(record: HTMLElement, testId: string): HTMLElement | null {
      return record.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
    }

    it('shows the status in words, the drop-off address and both times in local time', async () => {
      await open(historyReads([delivered]));
      const [record] = records();
      if (!record) throw new Error('no record rendered');

      expect(part(record, 'record-status')?.textContent?.trim()).toBe('Delivered');
      expect(record.textContent).toContain('Maarouf Street, Building 16, Floor 3, Cairo');

      const assigned = part(record, 'assigned-at')?.querySelector('time');
      const deliveredAt = part(record, 'delivered-at')?.querySelector('time');
      // The machine-readable value is the API's UTC instant; the visible text is a local date and time
      // (Dec 10 in every time zone from UTC−8 to UTC+14 for these instants), never the raw ISO string.
      expect(assigned?.getAttribute('datetime')).toBe('2026-12-10T08:30:00Z');
      expect(deliveredAt?.getAttribute('datetime')).toBe('2026-12-10T09:05:00Z');
      for (const time of [assigned, deliveredAt]) {
        expect(time?.textContent).toMatch(/Dec 1[01], 2026/);
        expect(time?.textContent).toMatch(/\d{1,2}:\d{2}\s?[AP]M/);
        expect(time?.textContent).not.toContain('T0');
      }
    });

    it('shows "—" for a time the API returns as null, and leaves out a missing floor', async () => {
      const underway: DeliveryHistoryResponse = {
        ...delivered,
        status: 'OutForDelivery',
        floor: null,
        deliveredAt: null,
      };
      await open(historyReads([underway]));
      const [record] = records();
      if (!record) throw new Error('no record rendered');

      expect(part(record, 'delivered-at')?.textContent).toContain('—');
      expect(part(record, 'delivered-at')?.querySelector('time')).toBeNull();
      expect(part(record, 'assigned-at')?.querySelector('time')).not.toBeNull();
      expect(record.textContent).toContain('Maarouf Street, Building 16, Cairo');
      expect(part(record, 'record-status')?.textContent?.trim()).toBe('On the way to the customer');
    });
  });

  describe('#64 reason', () => {
    function reason(record: HTMLElement | undefined): string | undefined {
      return record?.querySelector('[data-testid="record-reason"]')?.textContent?.trim();
    }

    it('shows the reason of a failed delivery in words', async () => {
      const failed: DeliveryHistoryResponse = {
        ...delivered,
        status: 'Failed',
        deliveredAt: null,
        reasonCode: 'CustomerUnreachable',
      };
      await open(historyReads([failed]));

      expect(reason(records()[0])).toBe('Reason: Customer unreachable');
    });

    it('shows whatever reason the API returns, for a cancelled delivery too, and none when it is null', async () => {
      const cancelled: DeliveryHistoryResponse = {
        ...delivered,
        id: 40,
        status: 'Cancelled',
        deliveredAt: null,
        reasonCode: 'SuspectedFraud',
      };
      await open(historyReads([cancelled, delivered]));
      const [first, second] = records();

      expect(reason(first)).toBe('Reason: Suspected fraud');
      expect(reason(second)).toBeUndefined();
    });
  });

  describe('#65 active records and title', () => {
    it('is titled "Your deliveries"', async () => {
      await open(historyReads([delivered]));

      expect(root().querySelector('h1')?.textContent?.trim()).toBe('Your deliveries');
    });

    it.each(['Assigned', 'ArrivedAtRestaurant', 'PickedUp', 'OutForDelivery'] as const)(
      'never labels an active %s record as delivered or completed',
      async (status) => {
        await open(historyReads([{ ...delivered, status, deliveredAt: null }]));
        const [record] = records();

        expect(record?.textContent).not.toMatch(/delivered|completed/i);
      },
    );
  });

  describe('#66 fresh load', () => {
    it('reads the history again each time it is opened, so a just-finished delivery appears', async () => {
      const underway: DeliveryHistoryResponse = { ...delivered, status: 'OutForDelivery', deliveredAt: null };
      await open(historyReads([underway], [delivered]));
      expect(records()[0]?.textContent).toContain('On the way to the customer');

      await harness.navigateByUrl('/queue');
      await harness.fixture.whenStable();
      await harness.navigateByUrl('/history');
      await harness.fixture.whenStable();

      expect(deliveriesApi.getDeliveryHistory).toHaveBeenCalledTimes(2);
      expect(records()).toHaveLength(1);
      expect(records()[0]?.querySelector('[data-testid="record-status"]')?.textContent?.trim()).toBe('Delivered');
    });
  });

  describe('#32 access unavailable', () => {
    it('shows the access-unavailable view with Sign out only when the history read is refused (403)', async () => {
      const denied: DeliveryError = { status: 403, code: DeliveryErrorCode.AccessDenied, title: 'Forbidden', isNetworkError: false };
      await open(historyReads(denied));
      const main = root().querySelector('main');
      const auth = TestBed.inject(AuthStore);

      expect(main?.querySelector('h1')?.textContent?.trim()).toBe('Access unavailable');
      expect(main?.textContent).not.toContain('Check your connection');
      expect(Array.from(main?.querySelectorAll('button') ?? []).map((b) => b.textContent?.trim())).toEqual(['Sign out']);
      Array.from(main?.querySelectorAll('button') ?? [])[0]?.click();
      expect(auth.signOut).toHaveBeenCalledOnce();
      expect(auth.signIn).not.toHaveBeenCalled();
    });
  });
});

