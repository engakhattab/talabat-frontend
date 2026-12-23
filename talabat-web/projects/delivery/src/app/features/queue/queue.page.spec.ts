import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AgentStatusApiService,
  DeliveriesApiService,
  DeliveryAgentStatus,
  DeliveryAgentStatusResponse,
  DeliveryIdResponse,
  PendingDeliveryResponse,
} from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { Observable, of, throwError } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';

/**
 * The queue screen through the real routes (design D9, D14, D15, D22; seam 1; test catalogue T5 #34–#45): the
 * Availability control, the pending queue and Claim. The generated clients return what the Delivery API would,
 * already mapped to the app's typed `DeliveryError`; the auth store is a double for a signed-in agent.
 */
describe('Queue screen', () => {
  let router: Router;
  let harness: RouterTestingHarness;
  let statusApi: {
    getCurrentDeliveryAgentStatus: ReturnType<typeof vi.fn<() => Observable<DeliveryAgentStatusResponse>>>;
    goOnline: ReturnType<typeof vi.fn<() => Observable<void>>>;
    goOffline: ReturnType<typeof vi.fn<() => Observable<void>>>;
  };
  let deliveriesApi: {
    getPendingDeliveries: ReturnType<typeof vi.fn<() => Observable<PendingDeliveryResponse[]>>>;
    assignDelivery: ReturnType<typeof vi.fn<(params: { deliveryId: number }) => Observable<DeliveryIdResponse>>>;
  };

  function failure(code: DeliveryErrorCode, status: number, isNetworkError = false): DeliveryError {
    return { status, code, title: 'Refused', isNetworkError };
  }

  /** Each element answers one status read, in order; the last one answers every read after it. */
  function statusReads(...answers: (DeliveryAgentStatus | DeliveryError)[]): () => Observable<DeliveryAgentStatusResponse> {
    let call = 0;
    return () => {
      const answer = answers[Math.min(call, answers.length - 1)];
      call += 1;
      return typeof answer === 'string' ? of({ status: answer }) : throwError(() => answer);
    };
  }

  async function open(
    status: () => Observable<DeliveryAgentStatusResponse>,
    pending: () => Observable<PendingDeliveryResponse[]> = () => of([]),
  ): Promise<void> {
    statusApi = {
      getCurrentDeliveryAgentStatus: vi.fn(status),
      goOnline: vi.fn(() => of(undefined)),
      goOffline: vi.fn(() => of(undefined)),
    };
    deliveriesApi = {
      getPendingDeliveries: vi.fn(pending),
      assignDelivery: vi.fn(({ deliveryId }: { deliveryId: number }) => of({ id: deliveryId })),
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
        { provide: AgentStatusApiService, useValue: statusApi },
        { provide: DeliveriesApiService, useValue: deliveriesApi },
      ],
    });
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/queue');
    await settle();
  }

  /** Lets the doubles' promise chains finish, then renders. */
  async function settle(): Promise<void> {
    if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
    for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
    await harness.fixture.whenStable();
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function availability(): HTMLElement | null {
    return root().querySelector('[data-testid="availability"]');
  }

  function availabilityButtons(): string[] {
    return Array.from(availability()?.querySelectorAll('button') ?? []).map((element) => element.textContent?.trim() ?? '');
  }

  function button(label: string | RegExp, within: ParentNode = root()): HTMLButtonElement | undefined {
    return Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((element) => {
      const text = element.textContent?.trim() ?? '';
      return typeof label === 'string' ? text === label : label.test(text);
    });
  }

  function notice(): string {
    const region = root().querySelector('[data-testid="queue-notice"]');
    return region?.textContent?.trim() ?? '';
  }

  describe('Availability control', () => {
    it('lets an offline agent go online, then shows the re-read Availability', async () => {
      await open(statusReads('Offline', 'Available'));

      expect(availability()?.textContent).toMatch(/you are offline/i);
      expect(availabilityButtons()).toEqual(['Go online']);

      button('Go online')?.click();
      await settle();

      expect(statusApi.goOnline).toHaveBeenCalledOnce();
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(availability()?.textContent).toMatch(/you are online/i);
      expect(availabilityButtons()).toEqual(['Go offline']);
    });

    it('lets an available agent go offline, then shows the re-read Availability', async () => {
      await open(statusReads('Available', 'Offline'));

      button('Go offline')?.click();
      await settle();

      expect(statusApi.goOffline).toHaveBeenCalledOnce();
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(availabilityButtons()).toEqual(['Go online']);
    });

    it('shows a busy agent "On a delivery" with no Availability action', async () => {
      await open(statusReads('Busy'));

      expect(availability()?.textContent).toContain('On a delivery');
      expect(availabilityButtons()).toEqual([]);
    });

    it('shows a suspended agent the suspended message with no Availability action and no Claim', async () => {
      await open(statusReads('Suspended'), () => of([pendingDelivery()]));

      expect(availability()?.textContent).toMatch(/suspended/i);
      expect(availabilityButtons()).toEqual([]);
      expect(button(/claim/i)).toBeUndefined();
    });

    it('explains a refused Availability change and shows the re-read state, not the requested one', async () => {
      await open(statusReads('Offline', 'Suspended'));
      statusApi.goOnline.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.InvalidDeliveryAgentStatusTransitionException, 409)),
      );

      button('Go online')?.click();
      await settle();

      expect(notice()).toMatch(/could not change your availability/i);
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(availability()?.textContent).toMatch(/suspended/i);
      expect(availabilityButtons()).toEqual([]);
    });

    it('shows a retryable error when the Availability cannot be read', async () => {
      await open(statusReads(failure(DeliveryErrorCode.Unknown, 0, true), 'Offline'));

      expect(availability()?.querySelector('[role="alert"]')).not.toBeNull();

      button('Try again', availability() ?? root())?.click();
      await settle();

      expect(availabilityButtons()).toEqual(['Go online']);
    });
  });

  describe('pending queue', () => {
    function queue(): HTMLElement | null {
      return root().querySelector('[data-testid="queue"]');
    }

    function cards(): HTMLElement[] {
      return Array.from(queue()?.querySelectorAll<HTMLElement>('li') ?? []);
    }

    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows a loading state while the queue is read', async () => {
      await open(statusReads('Available'), () => new Observable<PendingDeliveryResponse[]>());

      expect(queue()?.querySelector('[role="status"]')?.textContent).toContain('Loading the queue');
    });

    it('shows a retryable error when the queue cannot be read, and loads it on Try again', async () => {
      let calls = 0;
      await open(statusReads('Available'), () => {
        calls += 1;
        return calls === 1 ? throwError(() => failure(DeliveryErrorCode.Unknown, 0, true)) : of([pendingDelivery()]);
      });

      expect(queue()?.querySelector('[role="alert"]')).not.toBeNull();

      button('Try again', queue() ?? root())?.click();
      await settle();

      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      expect(cards()).toHaveLength(1);
    });

    it('marks each card with its delivery id, so a tester can pick one delivery among same-restaurant cards', async () => {
      await open(statusReads('Available'), () =>
        of([pendingDelivery({ id: 7 }), pendingDelivery({ id: 3 })]),
      );

      expect(cards().map((card) => card.getAttribute('data-delivery-id'))).toEqual(['7', '3']);
    });

    it('shows an empty state when no delivery is waiting', async () => {
      await open(statusReads('Available'), () => of([]));

      expect(queue()?.textContent).toMatch(/no deliveries are waiting/i);
      expect(cards()).toHaveLength(0);
    });

    it('shows one card per waiting delivery, in the order the API returns', async () => {
      await open(statusReads('Available'), () =>
        of([
          pendingDelivery({ id: 7, restaurantName: 'Zooba' }),
          pendingDelivery({ id: 3, restaurantName: 'Abou Shakra' }),
          pendingDelivery({ id: 5, restaurantName: 'Mezza Luna' }),
        ]),
      );

      expect(cards().map((card) => card.querySelector('h3')?.textContent?.trim())).toEqual([
        'Zooba',
        'Abou Shakra',
        'Mezza Luna',
      ]);
    });

    it('shows the restaurant, pickup street and city, kitchen status in words and waiting time, and no customer data', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-10T13:15:30Z'));
      const smuggled = Object.assign(
        pendingDelivery({ createdAt: '2026-12-10T13:03:00Z', fulfillmentStatus: 'ReadyForPickup' }),
        { customerName: 'Mona Adel', customerPhone: '+201001234567', dropOffStreet: '9 Hidden Lane' },
      );
      await open(statusReads('Available'), () =>
        of([smuggled, pendingDelivery({ id: 502, createdAt: '2026-12-10T12:00:00Z', fulfillmentStatus: 'Preparing' })]),
      );

      const [first, second] = cards().map((card) => card.textContent ?? '');
      expect(first).toContain('Koshary Abou Tarek');
      expect(first).toContain('16 Maarouf Street');
      expect(first).toContain('Cairo');
      expect(first).toContain('Ready for pickup');
      expect(first).not.toContain('ReadyForPickup');
      expect(first).toContain('Waiting 12 min');
      expect(first).not.toMatch(/Mona Adel|\+201001234567|9 Hidden Lane/);
      expect(second).toContain('Kitchen is preparing');
      expect(second).toContain('Waiting 1 h 15 min');
    });
  });

  describe('claim', () => {
    function claimButtons(): HTMLButtonElement[] {
      return Array.from(root().querySelectorAll<HTMLButtonElement>('[data-testid="queue"] li button')).filter(
        (element) => /claim/i.test(element.textContent ?? ''),
      );
    }

    it.each<DeliveryAgentStatus>(['Offline', 'Busy'])(
      'is disabled with "Go online to claim" when the agent is %s',
      async (status) => {
        await open(statusReads(status), () => of([pendingDelivery()]));

        const [claim] = claimButtons();
        expect(claim?.textContent?.trim()).toBe('Go online to claim');
        expect(claim?.disabled).toBe(true);

        claim?.click();
        await settle();
        expect(deliveriesApi.assignDelivery).not.toHaveBeenCalled();
      },
    );

    it('is enabled for an available agent', async () => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));

      const [claim] = claimButtons();
      expect(claim?.textContent?.trim()).toBe('Claim');
      expect(claim?.disabled).toBe(false);
    });

    it('claims once on a double tap, then opens the active delivery and re-reads the Availability', async () => {
      await open(statusReads('Available', 'Busy'), () => of([pendingDelivery({ id: 501 })]));

      const [claim] = claimButtons();
      claim?.click();
      claim?.click();
      await settle();

      expect(deliveriesApi.assignDelivery).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(router.url).toBe('/active');
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
    });

    it('says another agent took it and re-reads the queue when the claim race is lost', async () => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));
      deliveriesApi.assignDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.DeliveryAlreadyAssignedException, 409)),
      );

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/another agent took/i);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      expect(router.url).toBe('/queue');
    });

    it('explains a claim refused because the agent is not available and re-reads the Availability', async () => {
      await open(statusReads('Available', 'Offline'), () => of([pendingDelivery()]));
      deliveriesApi.assignDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.AgentNotAvailableException, 409)),
      );

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/not available to claim/i);
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(claimButtons()[0]?.textContent?.trim()).toBe('Go online to claim');
      expect(router.url).toBe('/queue');
    });

    it.each([
      ['an unknown code', failure(DeliveryErrorCode.Unknown, 500)],
      ['a network failure', failure(DeliveryErrorCode.Unknown, 0, true)],
      ['a code with no claim meaning', failure(DeliveryErrorCode.FulfillmentNotReady, 409)],
    ])('shows the generic message and re-reads the queue and Availability after %s', async (_case, error) => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));
      deliveriesApi.assignDelivery.mockReturnValue(throwError(() => error));

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/could not claim this delivery/i);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(router.url).toBe('/queue');
    });
  });

  describe('queue polling', () => {
    let visibility: DocumentVisibilityState = 'visible';

    function setVisibility(state: DocumentVisibilityState): void {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
    }

    async function advance(ms: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(ms);
      harness.fixture.detectChanges();
    }

    beforeEach(() => {
      visibility = 'visible';
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    });

    afterEach(() => {
      Reflect.deleteProperty(document, 'visibilityState');
      vi.useRealTimers();
    });

    it('re-reads the queue every queuePollMs and shows what it returns', async () => {
      let calls = 0;
      await open(statusReads('Available'), () => {
        calls += 1;
        return of(calls === 1 ? [] : [pendingDelivery({ restaurantName: 'Zooba' })]);
      });
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(1);

      await advance(19_999);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      expect(root().querySelector('[data-testid="queue"]')?.textContent).toContain('Zooba');

      await advance(20_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(3);
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledOnce();
    });

    it('pauses while the tab is hidden and re-reads at once when it is visible again', async () => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));

      setVisibility('hidden');
      await advance(120_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(1);

      setVisibility('visible');
      await advance(0);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);

      await advance(20_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(3);
    });

    it('stops when the agent leaves the queue', async () => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));

      await router.navigateByUrl('/history');
      await advance(0);
      expect(router.url).toBe('/history');

      await advance(120_000);
      setVisibility('hidden');
      setVisibility('visible');
      await advance(120_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(1);
    });

    it('keeps the shown cards when a poll fails, says so, and backs off', async () => {
      let calls = 0;
      await open(statusReads('Available'), () => {
        calls += 1;
        return calls === 2
          ? throwError(() => failure(DeliveryErrorCode.Unknown, 0, true))
          : of([pendingDelivery()]);
      });

      await advance(20_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      expect(root().querySelectorAll('[data-testid="queue"] li')).toHaveLength(1);
      expect(root().querySelector('[data-testid="queue"]')?.textContent).toMatch(/couldn't refresh/i);

      await advance(20_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      await advance(20_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(3);
      expect(root().querySelector('[data-testid="queue"]')?.textContent).not.toMatch(/couldn't refresh/i);
    });
  });

  describe('#32 access unavailable', () => {
    function mainButtons(): string[] {
      return Array.from(root().querySelectorAll('main button')).map((element) => element.textContent?.trim() ?? '');
    }

    it('shows the access-unavailable view with Sign out only when the queue read is refused (403)', async () => {
      await open(statusReads('Available'), () => throwError(() => failure(DeliveryErrorCode.AccessDenied, 403)));
      const auth = TestBed.inject(AuthStore);

      expect(root().querySelector('main h1')?.textContent?.trim()).toBe('Access unavailable');
      expect(availability()).toBeNull();
      expect(mainButtons()).toEqual(['Sign out']);
      button('Sign out', root().querySelector('main') ?? root())?.click();
      expect(auth.signOut).toHaveBeenCalledOnce();
      expect(auth.signIn).not.toHaveBeenCalled();
    });

    it('shows the access-unavailable view when the Availability read is refused (403)', async () => {
      await open(statusReads(failure(DeliveryErrorCode.AccessDenied, 403)));

      expect(root().querySelector('main h1')?.textContent?.trim()).toBe('Access unavailable');
      expect(mainButtons()).toEqual(['Sign out']);
    });
  });
});

function pendingDelivery(overrides: Partial<PendingDeliveryResponse> = {}): PendingDeliveryResponse {
  return {
    id: 501,
    orderId: 9001,
    restaurantId: 12,
    status: 'PendingAssignment',
    restaurantName: 'Koshary Abou Tarek',
    pickupStreet: '16 Maarouf Street',
    pickupCity: 'Cairo',
    createdAt: '2026-12-10T12:00:00Z',
    fulfillmentStatus: 'Preparing',
    orderTotal: 285,
    dishCount: 3,
    ...overrides,
  };
}
