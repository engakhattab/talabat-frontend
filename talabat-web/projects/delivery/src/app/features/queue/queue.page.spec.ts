import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  ActiveDeliveryResponse,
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
import { AvailabilityStore } from '../../core/availability/availability.store';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';

/**
 * The Work screen through the real routes (specs/007 D9, D14, D15, D22; specs/008 D19–D21, tests 47 and 48): the
 * Availability switch, the *Queue* and *Claim*, which the agent reads as "Work" and "Take it". The generated clients return what the Delivery API would,
 * already mapped to the app's typed `DeliveryError`; the auth store is a double for a signed-in agent.
 */
describe('Work screen', () => {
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
    getActiveDelivery: ReturnType<typeof vi.fn<() => Observable<ActiveDeliveryResponse>>>;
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
      getActiveDelivery: vi.fn(() => throwError(() => failure(DeliveryErrorCode.DeliveryNotFound, 404))),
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

  /** The On/Off switch of the header, or null when the Availability allows no change. */
  function workSwitch(): HTMLButtonElement | null {
    return availability()?.querySelector<HTMLButtonElement>('button[role="switch"]') ?? null;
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

      expect(availability()?.querySelector('h1')?.textContent).toMatch(/you’re offline/i);
      expect(workSwitch()?.getAttribute('aria-checked')).toBe('false');
      expect(workSwitch()?.textContent).toContain('Off');

      workSwitch()?.click();
      workSwitch()?.click();
      await settle();

      expect(statusApi.goOnline).toHaveBeenCalledOnce();
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(availability()?.querySelector('h1')?.textContent).toMatch(/you’re online/i);
      expect(workSwitch()?.getAttribute('aria-checked')).toBe('true');
      expect(workSwitch()?.textContent).toContain('On');
    });

    it('lets an available agent go offline, then shows the re-read Availability', async () => {
      await open(statusReads('Available', 'Offline'));

      workSwitch()?.click();
      await settle();

      expect(statusApi.goOffline).toHaveBeenCalledOnce();
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(workSwitch()?.getAttribute('aria-checked')).toBe('false');
    });

    it('shows a busy agent the way to their delivery, with no switch', async () => {
      await open(statusReads('Busy'));

      expect(availability()?.textContent).toMatch(/you’re on a delivery/i);
      expect(availability()?.querySelector('a[href="/active"]')).not.toBeNull();
      expect(workSwitch()).toBeNull();
    });

    it('tells a suspended agent who to contact, with no switch and nothing to take', async () => {
      await open(statusReads('Suspended'), () => of([pendingDelivery()]));

      expect(root().querySelector('main')?.textContent).toMatch(/your account is suspended/i);
      expect(root().querySelector('main')?.textContent).toMatch(/contact the otlob office/i);
      expect(workSwitch()).toBeNull();
      expect(button(/take it/i)).toBeUndefined();
    });

    it('explains a refused Availability change and shows the re-read state, not the requested one', async () => {
      await open(statusReads('Offline', 'Suspended'));
      statusApi.goOnline.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.InvalidDeliveryAgentStatusTransitionException, 409)),
      );

      workSwitch()?.click();
      await settle();

      expect(notice()).toMatch(/we couldn’t change that/i);
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(root().querySelector('main')?.textContent).toMatch(/suspended/i);
      expect(workSwitch()).toBeNull();
    });

    it.each<DeliveryAgentStatus>(['Offline', 'Busy'])(
      'says that "%s" may be old when a re-read fails, and lets the agent try again',
      async (status) => {
        await open(statusReads(status, failure(DeliveryErrorCode.Unknown, 0, true), 'Available'));
        await TestBed.inject(AvailabilityStore).refresh();
        await settle();

        expect(availability()?.querySelector('[role="alert"]')?.textContent).toMatch(/may be old/i);

        button('Try again', availability() ?? root())?.click();
        await settle();

        expect(availability()?.querySelector('[role="alert"]')).toBeNull();
        expect(workSwitch()?.getAttribute('aria-checked')).toBe('true');
      },
    );

    it('shows a retryable error when the Availability cannot be read', async () => {
      await open(statusReads(failure(DeliveryErrorCode.Unknown, 0, true), 'Offline'));

      expect(availability()?.querySelector('[role="alert"]')).not.toBeNull();

      button('Try again', availability() ?? root())?.click();
      await settle();

      expect(workSwitch()?.getAttribute('aria-checked')).toBe('false');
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

      expect(queue()?.querySelector('[role="status"]')?.textContent).toContain('Looking for work');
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

      expect(queue()?.textContent).toMatch(/nothing is waiting/i);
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
      expect(first).toContain('Food is ready');
      expect(first).not.toContain('ReadyForPickup');
      expect(first).toContain('Waiting 12 min');
      expect(first).not.toMatch(/Mona Adel|\+201001234567|9 Hidden Lane/);
      expect(second).toContain('Cooking');
      expect(second).toContain('Waiting 1 h 15 min');
    });

    it('shows the dishes and the cash to collect on every card, as the API sent them', async () => {
      await open(statusReads('Available'), () =>
        of([
          pendingDelivery({ id: 1, dishCount: 4, orderTotal: 210 }),
          pendingDelivery({ id: 2, dishCount: 1, orderTotal: 95.5 }),
        ]),
      );

      const [first, second] = cards().map(plainText);
      expect(first).toContain('4 dishes, collect EGP 210');
      expect(second).toContain('1 dish, collect EGP 95.50');
    });

    it('writes no code of the backend for a kitchen status it does not know', async () => {
      await open(statusReads('Available'), () =>
        of([pendingDelivery({ fulfillmentStatus: 'SomethingNew' as PendingDeliveryResponse['fulfillmentStatus'] })]),
      );

      expect(cards()[0]?.textContent).not.toContain('SomethingNew');
      expect(cards()[0]?.textContent).toContain('Ask the kitchen');
    });
  });

  describe('claim', () => {
    function claimButtons(): HTMLButtonElement[] {
      return Array.from(root().querySelectorAll<HTMLButtonElement>('[data-testid="queue"] li button')).filter(
        (element) => /take it/i.test(element.textContent ?? ''),
      );
    }

    it.each<[DeliveryAgentStatus, string]>([
      ['Offline', 'Go online to take it'],
      ['Busy', 'Finish your delivery to take it'],
    ])('is disabled when the agent is %s, and says "%s"', async (status, words) => {
      await open(statusReads(status), () => of([pendingDelivery()]));

      const [claim] = claimButtons();
      expect(claim?.textContent?.trim()).toBe(words);
      expect(claim?.disabled).toBe(true);

      claim?.click();
      await settle();
      expect(deliveriesApi.assignDelivery).not.toHaveBeenCalled();
    });

    it('is enabled for an available agent', async () => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));

      const [claim] = claimButtons();
      expect(claim?.textContent?.trim()).toBe('Take it');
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

    it('says another agent took it, and greys that delivery, when the claim race is lost', async () => {
      let reads = 0;
      await open(statusReads('Available'), () => {
        reads += 1;
        return of(reads === 1 ? [pendingDelivery()] : [pendingDelivery({ id: 502 })]);
      });
      deliveriesApi.assignDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.DeliveryAlreadyAssignedException, 409)),
      );

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/another agent took it/i);
      expect(notice()).toMatch(/nothing was added to your work/i);
      expect(root().querySelector('[data-delivery-id="501"]')?.textContent).toContain('Someone took it');
      expect(claimButtons()).toHaveLength(0);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      expect(router.url).toBe('/queue');

      button('See what’s waiting')?.click();
      await settle();

      expect(notice()).toBe('');
      expect(root().querySelector('[data-delivery-id="501"]')).toBeNull();
      expect(root().querySelector('[data-delivery-id="502"]')).not.toBeNull();
    });

    it('says another agent took it when both tapped at the same moment', async () => {
      let reads = 0;
      await open(statusReads('Available'), () => of(reads++ === 0 ? [pendingDelivery()] : []));
      deliveriesApi.assignDelivery.mockReturnValue(throwError(() => failure(DeliveryErrorCode.ConcurrencyConflict, 409)));

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/another agent took it/i);
      expect(root().querySelector('[data-delivery-id="501"]')?.textContent).toContain('Someone took it');
      expect(claimButtons()).toHaveLength(0);
    });

    it('does not name another agent when the delivery changed but is still waiting', async () => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));
      deliveriesApi.assignDelivery.mockReturnValue(throwError(() => failure(DeliveryErrorCode.ConcurrencyConflict, 409)));

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/you didn’t get it/i);
      expect(claimButtons()).toHaveLength(1);
    });

    it('leaves nothing to tap on a refused delivery that is gone from the list', async () => {
      let reads = 0;
      await open(statusReads('Available'), () => of(reads++ === 0 ? [pendingDelivery()] : []));
      deliveriesApi.assignDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.DeliveryTerminalStateException, 409)),
      );

      claimButtons()[0]?.click();
      await settle();

      expect(claimButtons()).toHaveLength(0);
    });

    it('opens the delivery when the answer to the claim got lost but the server gave it to this agent', async () => {
      await open(statusReads('Available', 'Busy'), () => of([pendingDelivery({ id: 501 })]));
      deliveriesApi.assignDelivery.mockReturnValue(throwError(() => failure(DeliveryErrorCode.Unknown, 0, true)));
      deliveriesApi.getActiveDelivery.mockReturnValue(of(claimed));

      claimButtons()[0]?.click();
      await settle();

      expect(deliveriesApi.assignDelivery).toHaveBeenCalledOnce();
      expect(router.url).toBe('/active');
    });

    it('does not call it a failure when nobody can say whether the claim arrived', async () => {
      await open(statusReads('Available'), () => of([pendingDelivery()]));
      const lost = failure(DeliveryErrorCode.Unknown, 0, true);
      deliveriesApi.assignDelivery.mockReturnValue(throwError(() => lost));
      deliveriesApi.getActiveDelivery.mockReturnValue(throwError(() => lost));

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/we don’t know yet if you got it/i);
      expect(root().querySelector('[data-testid="queue-notice"] a[href="/active"]')).not.toBeNull();
      expect(deliveriesApi.assignDelivery).toHaveBeenCalledOnce();
    });

    it('explains a claim refused because the agent is not available and re-reads the Availability', async () => {
      await open(statusReads('Available', 'Offline'), () => of([pendingDelivery()]));
      deliveriesApi.assignDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.AgentNotAvailableException, 409)),
      );

      claimButtons()[0]?.click();
      await settle();

      expect(notice()).toMatch(/you can’t take an order right now/i);
      expect(statusApi.getCurrentDeliveryAgentStatus).toHaveBeenCalledTimes(2);
      expect(claimButtons()[0]?.textContent?.trim()).toBe('Go online to take it');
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

      expect(notice()).toMatch(/you didn’t get it/i);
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

    /** One answer per read of the queue, in order; the last one answers every read after it. */
    function queueReads(...answers: PendingDeliveryResponse[][]): () => Observable<PendingDeliveryResponse[]> {
      let read = 0;
      return () => of(answers[Math.min(read++, answers.length - 1)] ?? []);
    }

    function shownIds(): (string | null)[] {
      return Array.from(root().querySelectorAll('[data-testid="queue"] li')).map((card) =>
        card.getAttribute('data-delivery-id'),
      );
    }

    it('never moves the list by itself: a taken delivery greys in place and new ones wait behind "Show 2 new"', async () => {
      await open(
        statusReads('Available'),
        queueReads(
          [pendingDelivery({ id: 1 }), pendingDelivery({ id: 2, restaurantName: 'Nile Pizza' }), pendingDelivery({ id: 3 })],
          [pendingDelivery({ id: 9 }), pendingDelivery({ id: 3 }), pendingDelivery({ id: 1 }), pendingDelivery({ id: 8 })],
        ),
      );
      expect(root().querySelector('[data-testid="queue"] h2')?.textContent?.trim()).toBe('3 waiting');

      await advance(20_000);

      expect(shownIds()).toEqual(['1', '2', '3']);
      const taken = root().querySelector('[data-delivery-id="2"]');
      expect(taken?.textContent).toContain('Nile Pizza');
      expect(taken?.textContent).toContain('Someone took it');
      expect(taken?.querySelector('button:not(:disabled)')).toBeNull();
      expect(root().querySelector('[data-testid="queue"] h2')?.textContent?.trim()).toBe('2 waiting');

      button('Show 2 new')?.click();
      harness.fixture.detectChanges();
      await advance(0);

      expect(shownIds()).toEqual(['9', '3', '1', '8']);
      expect(button(/^Show/)).toBeUndefined();
      expect(document.activeElement).toBe(root().querySelector('[data-testid="queue"] h2'));
    });

    it('counts one new delivery as "Show 1 new"', async () => {
      await open(
        statusReads('Available'),
        queueReads([pendingDelivery({ id: 1 })], [pendingDelivery({ id: 1 }), pendingDelivery({ id: 2 })]),
      );

      await advance(20_000);

      expect(button('Show 1 new')).toBeDefined();
      expect(shownIds()).toEqual(['1']);
    });

    it('updates a shown delivery where it stands when its food becomes ready', async () => {
      await open(
        statusReads('Available'),
        queueReads(
          [pendingDelivery({ id: 1 }), pendingDelivery({ id: 2 })],
          [pendingDelivery({ id: 2, fulfillmentStatus: 'ReadyForPickup' }), pendingDelivery({ id: 1 })],
        ),
      );

      await advance(20_000);

      expect(shownIds()).toEqual(['1', '2']);
      expect(root().querySelector('[data-delivery-id="2"]')?.textContent).toContain('Food is ready');
      expect(button(/^Show/)).toBeUndefined();
    });

    it('does not grey the delivery this agent is taking while the claim is on its way', async () => {
      await open(statusReads('Available'), queueReads([pendingDelivery({ id: 1 })], []));
      deliveriesApi.assignDelivery.mockReturnValue(new Observable<DeliveryIdResponse>());

      button('Take it')?.click();
      await advance(20_000);

      expect(root().querySelector('[data-delivery-id="1"]')?.textContent).not.toContain('Someone took it');
    });

    describe('after a claim nobody could follow up', () => {
      const lost = failure(DeliveryErrorCode.Unknown, 0, true);

      async function loseTheClaim(...reads: PendingDeliveryResponse[][]): Promise<void> {
        await open(statusReads('Available'), queueReads(...reads));
        deliveriesApi.assignDelivery.mockReturnValue(throwError(() => lost));
        deliveriesApi.getActiveDelivery.mockReturnValue(throwError(() => lost));
        button('Take it')?.click();
        await settle();
      }

      it('opens the delivery as soon as the server says this agent has it', async () => {
        await loseTheClaim([pendingDelivery({ id: 501 })], []);
        expect(root().querySelector('[data-delivery-id="501"]')?.textContent).not.toContain('Someone took it');

        deliveriesApi.getActiveDelivery.mockReturnValue(of(claimed));
        await advance(20_000);

        expect(router.url).toBe('/active');
        expect(deliveriesApi.assignDelivery).toHaveBeenCalledOnce();
      });

      it('says another agent took it once the server says this agent has nothing', async () => {
        await loseTheClaim([pendingDelivery({ id: 501 })], []);

        deliveriesApi.getActiveDelivery.mockReturnValue(throwError(() => failure(DeliveryErrorCode.DeliveryNotFound, 404)));
        await advance(20_000);

        expect(notice()).toMatch(/another agent took it/i);
        expect(root().querySelector('[data-delivery-id="501"]')?.textContent).toContain('Someone took it');
      });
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
      expect(root().querySelector('[data-testid="queue"]')?.textContent).toMatch(/not up to date since \d+:\d\d/i);

      await advance(20_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(2);
      await advance(20_000);
      expect(deliveriesApi.getPendingDeliveries).toHaveBeenCalledTimes(3);
      expect(root().querySelector('[data-testid="queue"]')?.textContent).not.toMatch(/not up to date/i);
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

/** What a person reads: one kind of space, however the currency is written. */
function plainText(element: Element): string {
  return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The delivery of the lost claim, as the server has it afterwards. */
const claimed: ActiveDeliveryResponse = {
  id: 501,
  orderId: 9001,
  restaurantId: 12,
  status: 'Assigned',
  restaurantName: 'Koshary Abou Tarek',
  pickupStreet: '16 Maarouf Street',
  pickupCity: 'Cairo',
  pickupBuildingNumber: '4',
  pickupFloor: null,
  dropOffStreet: '9 Road 233',
  dropOffCity: 'Maadi',
  dropOffBuildingNumber: '12',
  dropOffFloor: null,
  customerPhoneNumber: null,
  assignedAt: null,
  fulfillmentStatus: 'Preparing',
  orderTotal: 285,
  dishCount: 3,
  customerFirstName: 'Mona',
};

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
