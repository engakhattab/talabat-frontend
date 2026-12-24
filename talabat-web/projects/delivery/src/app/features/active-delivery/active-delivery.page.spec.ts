import { Dialog } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  ActiveDeliveryResponse,
  AgentStatusApiService,
  DeliveriesApiService,
  DeliveryAgentStatusResponse,
  DeliveryHistoryResponse,
  DeliveryIdResponse,
  FailDeliveryRequestParams,
  PendingDeliveryResponse,
} from '@talabat/api-delivery';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { Observable, Subject, of, throwError } from 'rxjs';

import { routes } from '../../app.routes';
import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';

type Answer = ActiveDeliveryResponse | DeliveryError;
type Command = ReturnType<typeof vi.fn<(params: { deliveryId: number }) => Observable<DeliveryIdResponse>>>;

/**
 * The Delivery screen through the real routes (specs/007 D7, D8, D15–D17 and its action matrix; specs/008 D19, D22–D26,
 * tests 49–54). The generated clients return what the Delivery API would, already mapped to the app's typed
 * `DeliveryError`; the auth store is a double for a signed-in agent. Dialogs are the real CDK dialogs.
 */
describe('Delivery screen', () => {
  let router: Router;
  let harness: RouterTestingHarness;
  let statusApi: {
    getCurrentDeliveryAgentStatus: ReturnType<typeof vi.fn<() => Observable<DeliveryAgentStatusResponse>>>;
    goOnline: ReturnType<typeof vi.fn<() => Observable<void>>>;
    goOffline: ReturnType<typeof vi.fn<() => Observable<void>>>;
  };
  let deliveriesApi: {
    getActiveDelivery: ReturnType<typeof vi.fn<() => Observable<ActiveDeliveryResponse>>>;
    getPendingDeliveries: ReturnType<typeof vi.fn<() => Observable<PendingDeliveryResponse[]>>>;
    getDeliveryHistory: ReturnType<typeof vi.fn<() => Observable<DeliveryHistoryResponse[]>>>;
    assignDelivery: Command;
    arrivedAtRestaurant: Command;
    pickUpOrder: Command;
    outForDelivery: Command;
    deliverOrder: Command;
    releaseDelivery: Command;
    failDelivery: ReturnType<typeof vi.fn<(params: FailDeliveryRequestParams) => Observable<DeliveryIdResponse>>>;
  };

  function failure(code: DeliveryErrorCode, status: number, isNetworkError = false): DeliveryError {
    return { status, code, title: 'Refused', isNetworkError };
  }

  const noActive = (): DeliveryError => failure(DeliveryErrorCode.DeliveryNotFound, 404);

  /** Each element answers one active-delivery read, in order; the last one answers every read after it. */
  function activeReads(...answers: Answer[]): () => Observable<ActiveDeliveryResponse> {
    let call = 0;
    return () => {
      const answer = answers[Math.min(call, answers.length - 1)];
      call += 1;
      if (answer === undefined) throw new Error('activeReads needs at least one answer');
      return 'code' in answer ? throwError(() => answer) : of(answer);
    };
  }

  /** Answers one command, in order with the others: the names say what reached the server. */
  function sent(): string[] {
    const commands = ['arrivedAtRestaurant', 'pickUpOrder', 'outForDelivery', 'deliverOrder', 'releaseDelivery', 'failDelivery'] as const;
    return commands
      .flatMap((name) => deliveriesApi[name].mock.invocationCallOrder.map((order) => ({ name, order })))
      .sort((a, b) => a.order - b.order)
      .map(({ name }) => name);
  }

  /** Slides with the keyboard: Enter confirms at once (DESIGN.md §5.3). */
  async function slide(label: string): Promise<void> {
    button(label)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    await settle();
  }

  const atTheCounter = activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'ReadyForPickup' });
  const pickedUp = activeDelivery({ status: 'PickedUp', fulfillmentStatus: 'HandedOver' });
  const onTheWay = activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' });
  const lostAnswer = (): DeliveryError => failure(DeliveryErrorCode.Unknown, 0, true);

  async function open(active: () => Observable<ActiveDeliveryResponse>, agent = 'agent-1'): Promise<void> {
    const ok = ({ deliveryId }: { deliveryId: number }): Observable<DeliveryIdResponse> => of({ id: deliveryId });
    statusApi = {
      getCurrentDeliveryAgentStatus: vi.fn(() => of<DeliveryAgentStatusResponse>({ status: 'Available' })),
      goOnline: vi.fn(() => of(undefined)),
      goOffline: vi.fn(() => of(undefined)),
    };
    deliveriesApi = {
      getActiveDelivery: vi.fn(active),
      getPendingDeliveries: vi.fn(() => of([])),
      getDeliveryHistory: vi.fn(() => of([])),
      assignDelivery: vi.fn(ok),
      arrivedAtRestaurant: vi.fn(ok),
      pickUpOrder: vi.fn(ok),
      outForDelivery: vi.fn(ok),
      deliverOrder: vi.fn(ok),
      releaseDelivery: vi.fn(ok),
      failDelivery: vi.fn(({ deliveryId }: FailDeliveryRequestParams) => of({ id: deliveryId })),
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
            user: signal({ subject: agent, displayName: 'Test Agent', roles: ['DeliveryAgent'] }).asReadonly(),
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
    await harness.navigateByUrl('/active');
    await settle();
  }

  /**
   * Lets the doubles' promise chains finish, then renders. With fake timers the zoneless scheduler's own timer is
   * fake too, so `whenStable` would wait for it forever: flush it and render directly instead.
   */
  async function settle(): Promise<void> {
    for (let round = 0; round < 2; round += 1) {
      if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
      for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
      if (vi.isFakeTimers()) harness.fixture.detectChanges();
      else await harness.fixture.whenStable();
    }
  }

  function root(): HTMLElement {
    return harness.fixture.nativeElement as HTMLElement;
  }

  function screen(): HTMLElement | null {
    return root().querySelector('[data-testid="active-delivery"]');
  }

  function button(label: string | RegExp, within: ParentNode = root()): HTMLButtonElement | undefined {
    return Array.from(within.querySelectorAll<HTMLButtonElement>('button')).find((element) => {
      const text = element.textContent?.trim() ?? '';
      return typeof label === 'string' ? text === label : label.test(text);
    });
  }

  afterEach(() => {
    TestBed.inject(Dialog).closeAll();
    localStorage.clear();
    vi.useRealTimers();
  });

  describe('states', () => {
    it('shows a loading state while the active delivery is read', async () => {
      await open(() => new Observable<ActiveDeliveryResponse>());

      const announced = Array.from(screen()?.querySelectorAll('[role="status"]') ?? []).map((region) => region.textContent);
      expect(announced.join(' ')).toContain('Loading your delivery');
    });

    it('shows a retryable error when the active delivery cannot be read, and loads it on Try again', async () => {
      await open(activeReads(failure(DeliveryErrorCode.Unknown, 0, true), activeDelivery()));

      expect(screen()?.querySelector('[role="alert"]')).not.toBeNull();

      button('Try again', screen() ?? root())?.click();
      await settle();

      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(screen()?.textContent).toContain('Koshary Abou Tarek');
    });

    it('says that nothing is on the way, with a way to Work, when the agent has no delivery', async () => {
      await open(activeReads(noActive()));

      expect(screen()?.textContent).toMatch(/you have no order right now/i);
      expect(screen()?.querySelector('[role="alert"]')).toBeNull();
      const toQueue = screen()?.querySelector<HTMLAnchorElement>('a[href="/queue"]');
      expect(toQueue).not.toBeNull();

      toQueue?.click();
      await settle();
      expect(router.url).toBe('/queue');
    });
  });

  function heading(): HTMLElement | null {
    return root().querySelector<HTMLElement>('main h1');
  }

  /** The one large lifecycle action, or null. */
  function primaryButton(): HTMLButtonElement | null {
    return root().querySelector<HTMLButtonElement>('[data-testid="primary-action"] button');
  }

  /** The way out, below the primary action and apart from it. */
  function secondaryLabels(): string[] {
    return Array.from(root().querySelectorAll('[data-testid="secondary-action"] button')).map(
      (element) => element.textContent?.trim() ?? '',
    );
  }

  function kitchenLine(): string {
    return root().querySelector('[data-testid="kitchen-status"]')?.textContent?.trim() ?? '';
  }

  function notice(): string {
    return root().querySelector('[data-testid="active-notice"]')?.textContent?.trim() ?? '';
  }

  function queueNotice(): string {
    return root().querySelector('[data-testid="queue-notice"]')?.textContent?.trim() ?? '';
  }

  function mapHref(): string {
    return root().querySelector('a[href^="https://www.google.com/maps"]')?.getAttribute('href') ?? '';
  }

  describe('one question per screen', () => {
    it('Assigned asks where to collect it: the kitchen, its address, the food and the cash', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));

      const text = plainText(screen());
      expect(text).toContain('Collect it from');
      expect(heading()?.textContent?.trim()).toBe('Koshary Abou Tarek');
      expect(text).toContain('#9001');
      expect(text).toContain('4, 16 Maarouf Street');
      expect(text).toContain('Floor 1, Cairo');
      expect(text).toContain('3 dishes, EGP 285 to collect');
      expect(text).not.toContain('Road 233');
      expect(primaryButton()?.textContent?.trim()).toBe('I’m at Koshary Abou Tarek');
      expect(secondaryLabels()).toEqual(['Give this order back']);
    });

    it('at the counter, the order number stands on the ticket with the first name and the dishes', async () => {
      await open(activeReads(atTheCounter));

      const ticket = plainText(root().querySelector('[data-testid="bag"]'));
      expect(ticket).toContain('9001');
      expect(ticket).toContain('for Mona');
      expect(ticket).toContain('3 dishes');
      expect(heading()?.textContent?.trim()).toBe('Your bag is ready');
      expect(kitchenLine()).toContain('Match the number on the bag');
      expect(button('I have the bag')?.disabled).toBe(false);
      expect(secondaryLabels()).toEqual(['Give this order back']);
      expect(plainText(screen())).not.toContain('Road 233');
    });

    it('OutForDelivery asks where it goes: the address, a call and the cash, and no way to give it back', async () => {
      await open(activeReads(onTheWay));

      const text = plainText(screen());
      expect(text).toContain('Take it to');
      expect(heading()?.textContent?.trim()).toBe('Mona');
      expect(text).toContain('12, 9 Road 233');
      expect(text).toContain('Floor 3, Maadi');
      expect(text).toContain('Collect EGP 285 in cash');
      expect(text).toContain('3 dishes from Koshary Abou Tarek');
      expect(text).not.toContain('Maarouf');
      const call = screen()?.querySelector<HTMLAnchorElement>('a[href^="tel:"]');
      expect(call?.getAttribute('href')).toBe('tel:+201001234567');
      expect(call?.textContent?.trim()).toBe('Call Mona');
      expect(primaryButton()?.textContent?.trim()).toBe('I’m at the door');
      expect(secondaryLabels()).toEqual(['I can’t deliver this']);
    });

    it('leaves out a missing floor', async () => {
      await open(activeReads(activeDelivery({ pickupFloor: null })));

      expect(screen()?.textContent).not.toMatch(/floor/i);
      expect(plainText(screen())).toContain('Cairo');
    });

    it.each([null, '  '])('has no "Call" when the phone number is %j', async (customerPhoneNumber) => {
      await open(activeReads(activeDelivery({ status: 'OutForDelivery', customerPhoneNumber })));

      expect(screen()?.querySelector('a[href^="tel:"]')).toBeNull();
      expect(screen()?.textContent).not.toMatch(/call/i);
    });

    it('opens Google Maps with the building, street and city of the kitchen, and nothing else', async () => {
      await open(activeReads(activeDelivery({ pickupStreet: 'Talaat Harb & 26 July #2', pickupFloor: '7' })));

      const link = new URL(mapHref());
      expect(link.origin + link.pathname).toBe('https://www.google.com/maps/search/');
      expect(link.searchParams.get('query')).toBe('4, Talaat Harb & 26 July #2, Cairo');
      expect([...link.searchParams.keys()].sort()).toEqual(['api', 'query']);
      expect(link.hash).toBe('');
      const anchor = root().querySelector('a[href^="https://www.google.com/maps"]');
      expect(anchor?.getAttribute('target')).toBe('_blank');
      expect(anchor?.getAttribute('rel')).toContain('noreferrer');
    });

    it('never sends the floor, the name or the phone of the customer to the map', async () => {
      await open(activeReads(activeDelivery({ status: 'OutForDelivery', dropOffFloor: '77' })));

      expect(new URL(mapHref()).searchParams.get('query')).toBe('12, 9 Road 233, Maadi');
      expect(decodeURIComponent(mapHref())).not.toMatch(/77|floor|Mona|1001234567/i);
    });

    it.each(['Delivered', 'Failed', 'Cancelled', 'PendingAssignment', 'SomethingNew'])(
      'a %s status is read-only with Reload and no lifecycle action',
      async (status) => {
        await open(
          activeReads(
            activeDelivery({ status: status as ActiveDeliveryResponse['status'] }),
            activeDelivery({ status: 'Assigned' }),
          ),
        );

        expect(primaryButton()).toBeNull();
        expect(secondaryLabels()).toEqual([]);
        expect(screen()?.textContent).not.toContain('SomethingNew');

        button('Reload', screen() ?? root())?.click();
        await settle();

        expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
        expect(primaryButton()?.textContent?.trim()).toBe('I’m at Koshary Abou Tarek');
      },
    );
  });

  describe('waiting for the kitchen', () => {
    it.each(['AwaitingRestaurant', 'Accepted', 'Preparing', 'SomethingNew'])(
      'with the kitchen at %s there is no slide, only a calm "Wait for the bag"',
      async (status) => {
        const fulfillmentStatus = status as ActiveDeliveryResponse['fulfillmentStatus'];
        await open(activeReads(activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus })));

        expect(heading()?.textContent?.trim()).toBe('Ask for this bag');
        expect(primaryButton()?.textContent?.trim()).toBe('Wait for the bag');
        expect(primaryButton()?.disabled).toBe(true);
        expect(button('I have the bag')).toBeUndefined();
        expect(kitchenLine()).toContain('This changes by itself');
        expect(screen()?.textContent).not.toContain(status);
        expect(screen()?.querySelector('[role="alert"]')).toBeNull();
        expect(notice()).toBe('');
        expect(secondaryLabels()).toEqual(['Give this order back']);
      },
    );

    it('stays calm, without an error, when the server says the kitchen is not ready after all', async () => {
      await open(
        activeReads(atTheCounter, activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'Preparing' })),
      );
      deliveriesApi.pickUpOrder.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.FulfillmentNotReady, 409)),
      );

      await slide('I have the bag');

      expect(sent()).toEqual(['pickUpOrder']);
      expect(notice()).toMatch(/the kitchen isn’t ready yet/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(primaryButton()?.textContent?.trim()).toBe('Wait for the bag');
    });
  });

  describe('forward steps', () => {
    it('"I’m at …" is a button: single-flight, then the delivery is read again and the focus moves on', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' }), activeDelivery({ status: 'ArrivedAtRestaurant' })));

      const arrive = primaryButton();
      arrive?.click();
      arrive?.click();
      await settle();

      expect(deliveriesApi.arrivedAtRestaurant).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(heading()?.textContent?.trim()).toBe('Ask for this bag');
      expect(document.activeElement).toBe(heading());
    });

    it('disables every action while one runs', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));
      deliveriesApi.arrivedAtRestaurant.mockReturnValue(new Observable<DeliveryIdResponse>());

      primaryButton()?.click();
      await settle();

      expect(primaryButton()?.disabled).toBe(true);
      expect(primaryButton()?.getAttribute('aria-busy')).toBe('true');
      expect(button('Give this order back')?.disabled).toBe(true);
    });

    it.each([
      DeliveryErrorCode.InvalidDeliveryStatusTransitionException,
      DeliveryErrorCode.DeliveryTerminalStateException,
      DeliveryErrorCode.DeliveryNotAssignedException,
      DeliveryErrorCode.ConcurrencyConflict,
    ])('explains a step refused with %s and shows the re-read state', async (code) => {
      await open(
        activeReads(activeDelivery({ status: 'Assigned' }), activeDelivery({ status: 'ArrivedAtRestaurant' })),
      );
      deliveriesApi.arrivedAtRestaurant.mockReturnValue(throwError(() => failure(code, 409)));

      primaryButton()?.click();
      await settle();

      expect(notice()).toMatch(/this order changed/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(heading()?.textContent?.trim()).toBe('Ask for this bag');
    });
  });

  describe('"I have the bag"', () => {
    it('sends the pickup and then the start of the trip, once each, and shows the way to the customer', async () => {
      await open(activeReads(atTheCounter, onTheWay));

      await slide('I have the bag');
      await slide('I have the bag');

      expect(sent()).toEqual(['pickUpOrder', 'outForDelivery']);
      expect(deliveriesApi.pickUpOrder).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(deliveriesApi.outForDelivery).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(heading()?.textContent?.trim()).toBe('Mona');
      expect(document.activeElement).toBe(heading());
    });

    it('asks once after a tap, and the second tap sends it', async () => {
      await open(activeReads(atTheCounter, onTheWay));
      const bag = button('I have the bag');

      bag?.click();
      await settle();
      expect(sent()).toEqual([]);
      expect(bag?.textContent).toMatch(/tap again/i);

      bag?.click();
      await settle();
      expect(sent()).toEqual(['pickUpOrder', 'outForDelivery']);
    });

    it('offers a button for the second step only when that one failed', async () => {
      await open(activeReads(atTheCounter, pickedUp, onTheWay));
      deliveriesApi.outForDelivery.mockReturnValueOnce(throwError(lostAnswer));

      await slide('I have the bag');

      expect(heading()?.textContent?.trim()).toBe('You have the bag');
      expect(screen()?.textContent).toMatch(/we saved your pickup, but not that you left/i);
      expect(primaryButton()?.textContent?.trim()).toBe('I’m on my way to Mona');
      expect(secondaryLabels()).toEqual(['I can’t deliver this']);

      primaryButton()?.click();
      await settle();

      expect(sent()).toEqual(['pickUpOrder', 'outForDelivery', 'outForDelivery']);
      expect(heading()?.textContent?.trim()).toBe('Mona');
    });

    it('offers the same button after a reload, because the server says how far it got', async () => {
      await open(activeReads(pickedUp, onTheWay));

      primaryButton()?.click();
      await settle();

      expect(sent()).toEqual(['outForDelivery']);
    });

    it('reads the delivery before it sends anything again when the answer to the pickup got lost', async () => {
      await open(activeReads(atTheCounter, pickedUp));
      deliveriesApi.pickUpOrder.mockReturnValue(throwError(lostAnswer));

      await slide('I have the bag');

      expect(sent()).toEqual(['pickUpOrder']);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(notice()).toBe('');
      expect(primaryButton()?.textContent?.trim()).toBe('I’m on my way to Mona');
    });

    it('reads the delivery first when the agent slides again and nobody knows whether the pickup arrived', async () => {
      await open(activeReads(atTheCounter, lostAnswer(), pickedUp));
      deliveriesApi.pickUpOrder.mockReturnValue(throwError(lostAnswer));
      await slide('I have the bag');
      expect(notice()).toMatch(/couldn’t reach the server/i);

      await slide('I have the bag');

      expect(sent()).toEqual(['pickUpOrder']);
      expect(primaryButton()?.textContent?.trim()).toBe('I’m on my way to Mona');
    });

    it('never sends a step again by itself after a network failure', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await open(activeReads(pickedUp));
      deliveriesApi.outForDelivery.mockReturnValue(throwError(lostAnswer));

      primaryButton()?.click();
      await settle();

      expect(notice()).toMatch(/couldn’t reach the server/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);

      await vi.advanceTimersByTimeAsync(120_000);
      expect(deliveriesApi.outForDelivery).toHaveBeenCalledOnce();
      expect(primaryButton()?.disabled).toBe(false);
    });
  });

  describe('at the door', () => {
    async function goToTheDoor(): Promise<void> {
      button('I’m at the door')?.click();
      await settle();
    }

    it('"I’m at the door" calls no API and shows the cash to take', async () => {
      await open(activeReads(onTheWay));
      const reads = deliveriesApi.getActiveDelivery.mock.calls.length;

      await goToTheDoor();

      expect(sent()).toEqual([]);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(reads);
      const text = plainText(screen());
      expect(heading()?.textContent?.trim()).toBe('Mona, floor 3');
      expect(text).toContain('Take from Mona');
      expect(root().querySelector('[data-testid="cash"]')?.textContent?.trim()).toBe('285');
      expect(text).toContain('Egyptian pounds, cash');
      expect(text).toContain('Hand over 3 dishes');
      expect(document.activeElement).toBe(heading());
      expect(secondaryLabels()).toEqual(['I can’t deliver this']);
    });

    it('writes both digits of the piastres', async () => {
      await open(activeReads(activeDelivery({ status: 'OutForDelivery', orderTotal: 95.5 })));
      await goToTheDoor();

      expect(root().querySelector('[data-testid="cash"]')?.textContent?.trim()).toBe('95.50');
    });

    it('goes back to the address with the arrow', async () => {
      await open(activeReads(onTheWay));
      await goToTheDoor();

      root().querySelector<HTMLButtonElement>('button[aria-label="Back to the address"]')?.click();
      await settle();

      expect(primaryButton()?.textContent?.trim()).toBe('I’m at the door');
    });

    it('is still at the door after a reload of the page', async () => {
      await open(activeReads(onTheWay));
      await goToTheDoor();
      TestBed.resetTestingModule();

      await open(activeReads(onTheWay));

      expect(button('Cash in, food out')).toBeDefined();
    });

    it.each([
      ['the next delivery', 'agent-1', 777],
      ['another agent on the same phone', 'agent-2', 501],
    ])('is forgotten for %s', async (_case, agent, id) => {
      await open(activeReads(onTheWay));
      await goToTheDoor();
      TestBed.resetTestingModule();

      await open(activeReads({ ...onTheWay, id }), agent);

      expect(primaryButton()?.textContent?.trim()).toBe('I’m at the door');
    });

    it('"Cash in, food out" records the delivery once and goes back to Work with the news', async () => {
      await open(activeReads(onTheWay));
      await goToTheDoor();
      const statusReadsBefore = statusApi.getCurrentDeliveryAgentStatus.mock.calls.length;

      const cash = button('Cash in, food out');
      cash?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      cash?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
      await settle();

      expect(deliveriesApi.deliverOrder).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(statusApi.getCurrentDeliveryAgentStatus.mock.calls.length).toBeGreaterThan(statusReadsBefore);
      expect(router.url).toBe('/queue');
      expect(queueNotice()).toContain('#9001 is delivered');
      expect(queueNotice()).toContain('You’re online again');
      expect(localStorage.length).toBe(0);
    });

    it('does not pull the agent out of another tab when the answer comes late', async () => {
      await open(activeReads(onTheWay));
      await goToTheDoor();
      const answer = new Subject<DeliveryIdResponse>();
      deliveriesApi.deliverOrder.mockReturnValue(answer);
      await slide('Cash in, food out');
      await router.navigateByUrl('/history');

      answer.next({ id: 501 });
      answer.complete();
      await settle();

      expect(router.url).toBe('/history');
      await router.navigateByUrl('/queue');
      await settle();
      expect(queueNotice()).toContain('#9001 is delivered');
    });

    it('says it on Work when the agent went there before the answer', async () => {
      await open(activeReads(onTheWay));
      await goToTheDoor();
      const answer = new Subject<DeliveryIdResponse>();
      deliveriesApi.deliverOrder.mockReturnValue(answer);
      await slide('Cash in, food out');
      await router.navigateByUrl('/queue');
      await settle();
      expect(queueNotice()).toBe('');

      answer.next({ id: 501 });
      answer.complete();
      await settle();

      expect(queueNotice()).toContain('#9001 is delivered');
    });

    it('stays at the door and reads the delivery again when the server refuses it', async () => {
      await open(activeReads(onTheWay));
      await goToTheDoor();
      deliveriesApi.deliverOrder.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.InvalidDeliveryStatusTransitionException, 409)),
      );

      await slide('Cash in, food out');

      expect(router.url).toBe('/active');
      expect(notice()).toMatch(/this order changed/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
    });
  });

  /** Dialogs render in the CDK overlay container, outside the harness root. */
  function dialog(testId: string): HTMLElement | null {
    return document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  }

  describe('release', () => {
    async function openRelease(): Promise<void> {
      button('Give this order back')?.click();
      await settle();
    }

    it('asks first, with the safe answer focused; keeping it makes no call', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));

      await openRelease();

      const confirm = dialog('release-dialog');
      expect(confirm).not.toBeNull();
      expect(confirm?.textContent).toMatch(/give order #9001 back\?/i);
      const keep = button('Keep it', confirm ?? document);
      expect(document.activeElement).toBe(keep);
      expect(document.querySelector('.tal-sheet-panel')).not.toBeNull();

      keep?.click();
      await settle();

      expect(dialog('release-dialog')).toBeNull();
      expect(deliveriesApi.releaseDelivery).not.toHaveBeenCalled();
      expect(router.url).toBe('/active');
    });

    it('gives it back once, re-reads the Availability and goes back to Work', async () => {
      await open(activeReads(activeDelivery({ status: 'ArrivedAtRestaurant' })));
      const statusReadsBefore = statusApi.getCurrentDeliveryAgentStatus.mock.calls.length;

      await openRelease();
      const confirm = button('Give it back', dialog('release-dialog') ?? document);
      confirm?.click();
      confirm?.click();
      await settle();

      expect(deliveriesApi.releaseDelivery).toHaveBeenCalledExactlyOnceWith({ deliveryId: 501 });
      expect(statusApi.getCurrentDeliveryAgentStatus.mock.calls.length).toBeGreaterThan(statusReadsBefore);
      expect(dialog('release-dialog')).toBeNull();
      expect(router.url).toBe('/queue');
      expect(queueNotice()).toMatch(/you gave order #9001 back/i);
    });

    it('explains a refused release, closes the dialog and shows the re-read delivery', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'ArrivedAtRestaurant' }),
          activeDelivery({ status: 'PickedUp', fulfillmentStatus: 'HandedOver' }),
        ),
      );
      deliveriesApi.releaseDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.InvalidDeliveryStatusTransitionException, 409)),
      );

      await openRelease();
      button('Give it back', dialog('release-dialog') ?? document)?.click();
      await settle();

      expect(dialog('release-dialog')).toBeNull();
      expect(router.url).toBe('/active');
      expect(notice()).toMatch(/this order changed/i);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(secondaryLabels()).toEqual(['I can’t deliver this']);
    });
  });

  describe('failure report', () => {
    const failureDialog = (): HTMLElement | null => dialog('failure-dialog');

    function reasons(): HTMLInputElement[] {
      return Array.from(failureDialog()?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []);
    }

    function reason(code: string): HTMLInputElement | undefined {
      return reasons().find((input) => input.value === code);
    }

    function noteField(): HTMLTextAreaElement | null {
      return failureDialog()?.querySelector<HTMLTextAreaElement>('textarea') ?? null;
    }

    async function choose(code: string): Promise<void> {
      reason(code)?.click();
      await settle();
    }

    async function type(text: string): Promise<void> {
      const field = noteField();
      if (field === null) throw new Error('no note field');
      field.value = text;
      field.dispatchEvent(new Event('input'));
      await settle();
    }

    async function submit(): Promise<void> {
      button('End order #9001', failureDialog() ?? document)?.click();
      await settle();
    }

    async function openReport(status: 'PickedUp' | 'OutForDelivery' = 'OutForDelivery'): Promise<void> {
      await open(activeReads(activeDelivery({ status, fulfillmentStatus: 'HandedOver' })));
      button('I can’t deliver this')?.click();
      await settle();
    }

    it('offers exactly the four agent reasons in words, none chosen', async () => {
      await openReport();

      expect(reasons().map((input) => input.value)).toEqual([
        'CustomerUnreachable',
        'WrongAddress',
        'CustomerRefused',
        'Other',
      ]);
      expect(reasons().some((input) => input.checked)).toBe(false);
      const text = failureDialog()?.textContent ?? '';
      expect(text).toContain('Nobody answers');
      expect(text).toContain('The address is wrong');
      expect(text).toContain('They don’t want it');
      expect(text).toContain('Another reason');
      expect(text).toContain('Mona sees the reason');
      expect(text).not.toContain('CustomerUnreachable');
    });

    it('does not say that the customer sees a reason they never get', async () => {
      await openReport();
      reasons().find((input) => input.value === 'Other')?.click();
      await settle();

      const text = failureDialog()?.textContent ?? '';
      expect(text).not.toContain('sees the reason');
      expect(text).toContain('Mona doesn’t see your note');
    });

    it('asks for a reason before sending anything', async () => {
      await openReport();

      await submit();

      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/choose a reason/i);
      expect(deliveriesApi.failDelivery).not.toHaveBeenCalled();
    });

    it('requires a note for Other', async () => {
      await openReport();
      await choose('Other');
      await type('   ');

      await submit();

      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/write a short note/i);
      expect(deliveriesApi.failDelivery).not.toHaveBeenCalled();
    });

    it('limits the note to 500 characters', async () => {
      await openReport();
      await choose('Other');
      await type('x'.repeat(501));

      expect(failureDialog()?.textContent).toContain('501/500');
      await submit();
      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/500 characters/i);
      expect(deliveriesApi.failDelivery).not.toHaveBeenCalled();

      await type('x'.repeat(500));
      expect(failureDialog()?.textContent).toContain('500/500');
      await submit();
      expect(deliveriesApi.failDelivery).toHaveBeenCalledOnce();
    });

    it('sends the code and the trimmed note once, re-reads the Availability and goes back to the queue', async () => {
      await openReport('PickedUp');
      const statusReadsBefore = statusApi.getCurrentDeliveryAgentStatus.mock.calls.length;
      await choose('Other');
      await type('  Gate locked, guard refused entry  ');

      button('End order #9001', failureDialog() ?? document)?.click();
      button('End order #9001', failureDialog() ?? document)?.click();
      await settle();

      expect(deliveriesApi.failDelivery).toHaveBeenCalledExactlyOnceWith({
        deliveryId: 501,
        failDeliveryBody: { reasonCode: 'Other', note: 'Gate locked, guard refused entry' },
      });
      expect(statusApi.getCurrentDeliveryAgentStatus.mock.calls.length).toBeGreaterThan(statusReadsBefore);
      expect(failureDialog()).toBeNull();
      expect(router.url).toBe('/queue');
      expect(queueNotice()).toMatch(/order #9001 is closed/i);
    });

    it('sends a null note when a coded reason has no note', async () => {
      await openReport();
      await choose('CustomerUnreachable');

      await submit();

      expect(deliveriesApi.failDelivery).toHaveBeenCalledExactlyOnceWith({
        deliveryId: 501,
        failDeliveryBody: { reasonCode: 'CustomerUnreachable', note: null },
      });
    });

    it.each([
      DeliveryErrorCode.ReasonNoteRequiredException,
      DeliveryErrorCode.ReasonNoteTooLongException,
      DeliveryErrorCode.ReasonCodeNotAllowedException,
      DeliveryErrorCode.ReasonCodeRequiredException,
    ])('keeps the dialog and the entered text when the server refuses it with %s', async (code) => {
      await openReport();
      deliveriesApi.failDelivery.mockReturnValue(throwError(() => failure(code, 400)));
      await choose('Other');
      await type('Building has no number');

      await submit();

      expect(failureDialog()).not.toBeNull();
      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/couldn’t save this reason/i);
      expect(reason('Other')?.checked).toBe(true);
      expect(noteField()?.value).toBe('Building has no number');
      expect(router.url).toBe('/active');
    });

    it('keeps the text after a network failure and does not retry', async () => {
      await openReport();
      deliveriesApi.failDelivery.mockReturnValue(throwError(() => failure(DeliveryErrorCode.Unknown, 0, true)));
      await choose('WrongAddress');

      await submit();

      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/couldn’t reach the server/i);
      expect(reason('WrongAddress')?.checked).toBe(true);
      expect(deliveriesApi.failDelivery).toHaveBeenCalledOnce();
    });

    it('cannot be closed while the reason is on its way, so a refusal is always seen', async () => {
      await openReport();
      const answer = new Subject<DeliveryIdResponse>();
      deliveriesApi.failDelivery.mockReturnValue(answer);
      await choose('WrongAddress');
      await submit();

      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      await settle();
      answer.error(failure(DeliveryErrorCode.ReasonCodeNotAllowedException, 400));
      await settle();

      expect(failureDialog()?.querySelector('[role="alert"]')?.textContent).toMatch(/couldn’t save this reason/i);

      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      await settle();
      expect(failureDialog()).toBeNull();
    });

    it('closes the dialog, explains and re-reads when the delivery changed meanwhile', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' }),
          noActive(),
        ),
      );
      button('I can’t deliver this')?.click();
      await settle();
      deliveriesApi.failDelivery.mockReturnValue(
        throwError(() => failure(DeliveryErrorCode.DeliveryTerminalStateException, 409)),
      );
      await choose('CustomerRefused');

      await submit();

      expect(failureDialog()).toBeNull();
      expect(router.url).toBe('/active');
      expect(heading()?.textContent).toMatch(/order #9001 isn’t with you any more/i);
    });
  });

  describe('polling', () => {
    let visibility: DocumentVisibilityState = 'visible';

    function setVisibility(state: DocumentVisibilityState): void {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
    }

    async function advance(ms: number): Promise<void> {
      await vi.advanceTimersByTimeAsync(ms);
      await settle();
    }

    beforeEach(() => {
      visibility = 'visible';
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    });

    afterEach(() => {
      Reflect.deleteProperty(document, 'visibilityState');
    });

    it('re-reads every activeDeliveryPollMs and brings the slide back by itself when the kitchen is ready', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'Preparing' }),
          activeDelivery({ status: 'ArrivedAtRestaurant', fulfillmentStatus: 'ReadyForPickup' }),
        ),
      );
      expect(primaryButton()?.textContent?.trim()).toBe('Wait for the bag');

      await advance(9_999);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(button('I have the bag')?.disabled).toBe(false);
      expect(kitchenLine()).toContain('It’s ready');

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(3);
    });

    it('drops an old connection error when a poll shows that the step was saved', async () => {
      const assigned = activeDelivery({ status: 'Assigned', fulfillmentStatus: 'Preparing' });
      await open(activeReads(assigned, lostAnswer(), { ...assigned, status: 'ArrivedAtRestaurant' }));
      deliveriesApi.arrivedAtRestaurant.mockReturnValue(throwError(lostAnswer));
      button(/^I’m at /)?.click();
      await settle();
      expect(screen()?.textContent).toMatch(/couldn’t reach the server/i);

      await vi.advanceTimersByTimeAsync(20_000);
      await settle();

      expect(heading()?.textContent).not.toBe('Koshary Abou Tarek');
      expect(screen()?.textContent).not.toMatch(/couldn’t reach the server/i);
    });

    it('pauses while the tab is hidden and re-reads at once when it is visible again', async () => {
      await open(activeReads(activeDelivery()));

      setVisibility('hidden');
      await advance(60_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(1);

      setVisibility('visible');
      await advance(0);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
    });

    it('stops when the agent leaves the screen', async () => {
      await open(activeReads(activeDelivery()));

      await router.navigateByUrl('/history');
      await advance(0);
      await advance(120_000);
      setVisibility('hidden');
      setVisibility('visible');
      await advance(120_000);

      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['a terminal status', activeDelivery({ status: 'Delivered', fulfillmentStatus: 'HandedOver' })],
      ['no active delivery', failure(DeliveryErrorCode.DeliveryNotFound, 404)],
    ] as const)('stops on %s', async (_case, answer) => {
      await open(activeReads(activeDelivery({ status: 'OutForDelivery', fulfillmentStatus: 'HandedOver' }), answer));

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      await advance(120_000);
      setVisibility('hidden');
      setVisibility('visible');
      await advance(0);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
    });

    it('keeps the shown delivery when a poll fails, says so, and backs off', async () => {
      await open(
        activeReads(
          activeDelivery({ status: 'Assigned' }),
          failure(DeliveryErrorCode.Unknown, 0, true),
          activeDelivery({ status: 'Assigned' }),
        ),
      );

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      expect(primaryButton()?.textContent?.trim()).toBe('I’m at Koshary Abou Tarek');
      expect(screen()?.textContent).toMatch(/not up to date since \d+:\d\d/i);

      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(2);
      await advance(10_000);
      expect(deliveriesApi.getActiveDelivery).toHaveBeenCalledTimes(3);
      expect(screen()?.textContent).not.toMatch(/not up to date/i);
    });
  });

  describe('when the delivery disappears', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    });

    /** The delivery is shown, then the next poll finds none; History answers what became of it. */
    async function disappear(
      history: () => Observable<DeliveryHistoryResponse[]>,
      before = activeDelivery({ status: 'Assigned' }),
    ): Promise<void> {
      await open(activeReads(before, noActive()));
      deliveriesApi.getDeliveryHistory.mockImplementation(history);
      await vi.advanceTimersByTimeAsync(10_000);
      await settle();
    }

    it('says that the order was cancelled, why, and that there is no need to go there', async () => {
      await disappear(() => of([ended({ id: 1 }), ended({ status: 'Cancelled', reasonCode: 'KitchenIssue' })]));

      expect(heading()?.textContent).toMatch(/order #9001\s+was cancelled/i);
      expect(screen()?.textContent).toContain('A problem in the kitchen.');
      expect(screen()?.textContent).toContain('You don’t need to go to Koshary Abou Tarek.');
      expect(screen()?.textContent).toContain('You can take another order now.');
      expect(document.activeElement).toBe(heading());

      const work = Array.from(screen()?.querySelectorAll('a') ?? []).find((link) => /see what’s waiting/i.test(link.textContent ?? ''));
      expect(work?.getAttribute('href')).toBe('/queue');
    });

    it.each([
      ['on another screen', false],
      ['closed, and the page loads again', true],
    ])('says what became of it when it was cancelled while Delivery was %s', async (_case, reload) => {
      await open(activeReads(activeDelivery({ status: 'Assigned' }), noActive()));
      if (reload) {
        TestBed.resetTestingModule();
        await open(activeReads(noActive()));
        expect(heading()?.textContent).toMatch(/order #9001 isn’t with you any more/i);
        return;
      }
      deliveriesApi.getDeliveryHistory.mockReturnValue(of([ended({ status: 'Cancelled', reasonCode: 'KitchenIssue' })]));
      await router.navigateByUrl('/queue');
      await router.navigateByUrl('/active');
      await settle();

      expect(heading()?.textContent).toMatch(/order #9001\s+was cancelled/i);
      expect(screen()?.textContent).toContain('A problem in the kitchen.');
      expect(localStorage.length).toBe(0);
    });

    it('never tells another agent on the same phone about it', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' })));
      TestBed.resetTestingModule();

      await open(activeReads(noActive()), 'agent-2');

      expect(screen()?.textContent).toMatch(/you have no order right now/i);
    });

    it('leaves out a reason it does not know, and never shows its code', async () => {
      const reasonCode = 'SomethingNew' as DeliveryHistoryResponse['reasonCode'];
      await disappear(() => of([ended({ status: 'Cancelled', reasonCode })]));

      expect(heading()?.textContent).toMatch(/was cancelled/i);
      expect(screen()?.textContent).not.toContain('SomethingNew');
    });

    it('says delivered, not cancelled, when this agent delivered it and only the answer got lost', async () => {
      await open(activeReads(onTheWay, noActive()));
      deliveriesApi.getDeliveryHistory.mockReturnValue(of([ended({ status: 'Delivered' })]));
      deliveriesApi.deliverOrder.mockReturnValue(throwError(lostAnswer));
      button('I’m at the door')?.click();
      await settle();

      await slide('Cash in, food out');

      expect(router.url).toBe('/queue');
      expect(queueNotice()).toContain('#9001 is delivered');
      expect(deliveriesApi.deliverOrder).toHaveBeenCalledOnce();
    });

    it('says given back, not cancelled, when only the answer to that got lost', async () => {
      await open(activeReads(activeDelivery({ status: 'Assigned' }), noActive()));
      deliveriesApi.releaseDelivery.mockReturnValue(throwError(lostAnswer));

      button('Give this order back')?.click();
      await settle();
      button('Give it back', dialog('release-dialog') ?? document)?.click();
      await settle();

      expect(router.url).toBe('/queue');
      expect(queueNotice()).toMatch(/you gave order #9001 back/i);
      expect(deliveriesApi.releaseDelivery).toHaveBeenCalledOnce();
    });

    it('says closed when only the answer to "I can’t deliver this" got lost', async () => {
      await open(activeReads(onTheWay, noActive()));
      deliveriesApi.getDeliveryHistory.mockReturnValue(of([ended({ status: 'Failed', reasonCode: 'WrongAddress' })]));
      deliveriesApi.failDelivery.mockReturnValue(throwError(lostAnswer));

      button('I can’t deliver this')?.click();
      await settle();
      dialog('failure-dialog')?.querySelector<HTMLInputElement>('input[value="WrongAddress"]')?.click();
      await settle();
      button('End order #9001', dialog('failure-dialog') ?? document)?.click();
      await settle();

      expect(dialog('failure-dialog')).toBeNull();
      expect(router.url).toBe('/queue');
      expect(queueNotice()).toMatch(/order #9001 is closed/i);
      expect(deliveriesApi.failDelivery).toHaveBeenCalledOnce();
    });

    it.each([
      ['History cannot answer', () => throwError(() => failure(DeliveryErrorCode.Unknown, 0, true))],
      ['History does not know it, because it was given back', () => of([])],
    ])('uses a neutral sentence when %s', async (_case, history) => {
      await disappear(history);

      expect(heading()?.textContent).toMatch(/order #9001 isn’t with you any more/i);
      expect(screen()?.textContent).not.toMatch(/cancelled/i);
    });

    it('ignores a poll that was on its way when the agent delivered the order', async () => {
      const poll = new Subject<ActiveDeliveryResponse>();
      let read = 0;
      await open(() => (read++ === 0 ? of(onTheWay) : poll));
      const answer = new Subject<DeliveryIdResponse>();
      deliveriesApi.deliverOrder.mockReturnValue(answer);
      button('I’m at the door')?.click();
      await settle();
      await vi.advanceTimersByTimeAsync(10_000);

      await slide('Cash in, food out');
      poll.error(noActive());
      await settle();
      expect(heading()?.textContent).not.toMatch(/isn’t with you/i);
      expect(deliveriesApi.getDeliveryHistory).not.toHaveBeenCalled();

      answer.next({ id: 501 });
      answer.complete();
      await settle();
      expect(queueNotice()).toContain('#9001 is delivered');
    });
  });

  describe('#32 access unavailable', () => {
    it('shows the access-unavailable view with Sign out only when the active read is refused (403)', async () => {
      await open(activeReads(failure(DeliveryErrorCode.AccessDenied, 403)));
      await settle();
      const main = root().querySelector('main');
      const auth = TestBed.inject(AuthStore);

      expect(main?.querySelector('h1')?.textContent?.trim()).toBe('Access unavailable');
      expect(main?.textContent).not.toContain('Check your connection');
      expect(Array.from(main?.querySelectorAll('button') ?? []).map((b) => b.textContent?.trim())).toEqual(['Sign out']);
      button('Sign out', main ?? root())?.click();
      expect(auth.signOut).toHaveBeenCalledOnce();
      expect(auth.signIn).not.toHaveBeenCalled();
    });
  });
});

/** What a person reads: one kind of space, however the currency is written. */
function plainText(element: Element | null): string {
  return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The record History keeps of the delivery below. */
function ended(overrides: Partial<DeliveryHistoryResponse> = {}): DeliveryHistoryResponse {
  return {
    id: 501,
    orderId: 9001,
    restaurantId: 12,
    status: 'Delivered',
    street: '9 Road 233',
    city: 'Maadi',
    buildingNumber: '12',
    floor: '3',
    assignedAt: '2026-12-10T12:05:00Z',
    deliveredAt: null,
    reasonCode: null,
    ...overrides,
  };
}

function activeDelivery(overrides: Partial<ActiveDeliveryResponse> = {}): ActiveDeliveryResponse {
  return {
    id: 501,
    orderId: 9001,
    restaurantId: 12,
    status: 'Assigned',
    restaurantName: 'Koshary Abou Tarek',
    pickupStreet: '16 Maarouf Street',
    pickupCity: 'Cairo',
    pickupBuildingNumber: '4',
    pickupFloor: '1',
    dropOffStreet: '9 Road 233',
    dropOffCity: 'Maadi',
    dropOffBuildingNumber: '12',
    dropOffFloor: '3',
    customerPhoneNumber: '+201001234567',
    assignedAt: '2026-12-10T12:05:00Z',
    fulfillmentStatus: 'Preparing',
    orderTotal: 285,
    dishCount: 3,
    customerFirstName: 'Mona',
    ...overrides,
  };
}
