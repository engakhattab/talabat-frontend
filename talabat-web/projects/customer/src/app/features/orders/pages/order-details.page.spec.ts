import { BreakpointObserver } from '@angular/cdk/layout';
import { Dialog } from '@angular/cdk/dialog';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import {
  AddressesApiService,
  CancellationActor,
  CartApiService,
  CatalogApiService,
  CustomerApiService,
  CustomerOrderStatus,
  FulfillmentReasonCode,
  OrderDetailResponse,
  OrderTimelineDto,
  OrdersApiService,
} from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';

import { CUSTOMER_POLL_INTERVALS } from '../../../core/config/customer-poll-intervals';
import { AppError, AppErrorCode } from '../../../core/errors/app-error';
import { PlacedOrderNoticeStore } from '../../../core/placed-order/placed-order-notice.store';
import { OrderDetailsPage } from './order-details.page';

const { Placed, Accepted, Preparing, ReadyForPickup, OnTheWay, Delivered, Rejected, Cancelled, DeliveryFailed } =
  CustomerOrderStatus;

const NOT_PAID = 'You haven’t paid anything.';

/** The evening of the boards, on the clock of whoever reads the page. */
const tonight = (hour: number, minute: number): string => new Date(2026, 11, 23, hour, minute).toISOString();
const money = (amount: number) => ({ amount, currency: 'EGP' });

const noTimes: OrderTimelineDto = {
  acceptedAt: null,
  preparingAt: null,
  readyAt: null,
  onTheWayAt: null,
  deliveredAt: null,
  endedAt: null,
};
const acceptedTimes: OrderTimelineDto = { ...noTimes, acceptedAt: tonight(20, 14) };
const cookingTimes: OrderTimelineDto = { ...acceptedTimes, preparingAt: tonight(20, 16) };
const readyTimes: OrderTimelineDto = { ...cookingTimes, readyAt: tonight(20, 33) };
const onTheWayTimes: OrderTimelineDto = { ...readyTimes, onTheWayAt: tonight(20, 35) };

/** The times the API sends for an order in each status: a stage it never reached has none. */
const timelines: Record<CustomerOrderStatus, OrderTimelineDto> = {
  [Placed]: noTimes,
  [Accepted]: acceptedTimes,
  [Preparing]: cookingTimes,
  [ReadyForPickup]: readyTimes,
  [OnTheWay]: onTheWayTimes,
  [Delivered]: { ...onTheWayTimes, deliveredAt: tonight(20, 44) },
  [Rejected]: { ...noTimes, endedAt: tonight(20, 15) },
  [Cancelled]: { ...noTimes, endedAt: tonight(20, 13) },
  [DeliveryFailed]: { ...onTheWayTimes, endedAt: tonight(20, 58) },
};

/** From pickup on, an agent always has the order. */
const withAgent: readonly CustomerOrderStatus[] = [OnTheWay, Delivered, DeliveryFailed];

const orderIn = (status: CustomerOrderStatus, extra: Partial<OrderDetailResponse> = {}): OrderDetailResponse => {
  const deliveryAgentAssigned = extra.deliveryAgentAssigned ?? withAgent.includes(status);
  return {
    id: 35,
    customerId: 12,
    restaurantId: 7,
    restaurantName: 'Cairo Grill',
    status,
    deliveryAgentAssigned,
    deliveryAgentFirstName: deliveryAgentAssigned ? 'Omar' : null,
    cancelledBy: null,
    reasonCode: null,
    placedAt: tonight(20, 12),
    deliveryAddress: { street: '26 July Street', buildingNumber: '14', floor: '3', city: 'Cairo' },
    items: [
      { productName: 'Mixed Grill Plate', unitPrice: money(185), quantity: 2, lineTotal: money(370), productId: 101 },
      { productName: 'Chicken Shawarma', unitPrice: money(95), quantity: 1, lineTotal: money(95), productId: 102 },
    ],
    // On purpose not the sum of the lines: the page adds nothing up.
    total: money(485),
    timeline: timelines[status],
    ...extra,
  };
};

const offline: AppError = {
  status: 0,
  code: AppErrorCode.Unknown,
  title: 'Cannot reach the server',
  isNetworkError: true,
};
const refusal = (status: number, code: AppErrorCode): AppError => ({
  status,
  code,
  title: 'A raw backend title',
  detail: 'A raw backend sentence.',
  isNetworkError: false,
});

describe('OrderDetailsPage', () => {
  let fixture: ComponentFixture<unknown>;
  let host: HTMLElement;
  let api: { getOrderDetails: ReturnType<typeof vi.fn>; cancelOrder: ReturnType<typeof vi.fn> };

  const textOf = (element: Element | null | undefined): string =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const pageText = (): string => textOf(host);
  const headline = (): string => textOf(host.querySelector('h1'));

  const settle = async (): Promise<void> => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
    fixture.detectChanges();
    TestBed.tick();
    await vi.advanceTimersByTimeAsync(0);
    fixture.detectChanges();
  };

  const advance = async (ms: number): Promise<void> => {
    await vi.advanceTimersByTimeAsync(ms);
    await settle();
  };

  const answers = (...responses: (OrderDetailResponse | AppError)[]): void => {
    const answer = (response: OrderDetailResponse | AppError): Observable<OrderDetailResponse> =>
      'code' in response ? throwError(() => response) : of(response);
    responses.forEach((response, index) => {
      if (index === responses.length - 1) api.getOrderDetails.mockReturnValue(answer(response));
      else api.getOrderDetails.mockReturnValueOnce(answer(response));
    });
  };

  const open = async (orderId = '35'): Promise<void> => {
    const created = TestBed.createComponent(OrderDetailsPage);
    created.componentRef.setInput('orderId', orderId);
    created.detectChanges();
    fixture = created;
    host = created.nativeElement as HTMLElement;
    document.body.append(host);
    await settle();
  };

  const show = async (order: OrderDetailResponse): Promise<void> => {
    answers(order);
    await open();
  };

  const button = (name: string, within: ParentNode = host): HTMLButtonElement | undefined =>
    Array.from(within.querySelectorAll('button')).find((candidate) => textOf(candidate) === name);
  const press = async (name: string, within: ParentNode = host): Promise<void> => {
    const target = button(name, within);
    if (!target) throw new Error(`no button "${name}" on: ${textOf(document.body)}`);
    target.focus();
    target.click();
    await settle();
  };
  const linkTo = (name: string): string | null | undefined =>
    Array.from(host.querySelectorAll('a'))
      .find((link) => (link.getAttribute('aria-label') ?? textOf(link)) === name)
      ?.getAttribute('href');

  /** How many segments the ring beside the headline has filled. */
  const filledSegments = (): number =>
    host.querySelectorAll('[data-testid="order-ring"] [data-segment="filled"]').length;
  /** The stage line as "label time" rows. */
  const stageLine = (): string[] =>
    Array.from(host.querySelectorAll('tal-stage-line li')).map((stage) =>
      [stage.querySelector('[data-stage-label]'), stage.querySelector('[data-stage-time]')]
        .filter((part) => part !== null)
        .map(textOf)
        .join(' '),
    );

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
      now: new Date(2026, 11, 23, 20, 46),
    });
    api = { getOrderDetails: vi.fn(), cancelOrder: vi.fn() };
    TestBed.configureTestingModule({
      providers: [
        { provide: OrdersApiService, useValue: api },
        // Nobody is signed in here: what "Order again" does with the tray is in after-the-order.spec.ts.
        { provide: AuthStore, useValue: { isAuthenticated: signal(false), initialized: signal(true), user: signal(null) } },
        { provide: AddressesApiService, useValue: {} },
        { provide: CartApiService, useValue: {} },
        { provide: CatalogApiService, useValue: { getRestaurantMenu: () => NEVER } },
        { provide: CustomerApiService, useValue: {} },
        { provide: CUSTOMER_POLL_INTERVALS, useValue: { orderStatusPollMs: 10_000, orderListPollMs: 20_000 } },
        { provide: BreakpointObserver, useValue: { observe: () => of({ matches: false, breakpoints: {} }) } },
        provideRouter([{ path: 'orders/:orderId', component: OrderDetailsPage }], withComponentInputBinding()),
      ],
    });
  });

  afterEach(() => {
    TestBed.inject(Dialog).closeAll();
    host?.remove();
    vi.useRealTimers();
  });

  describe('the page', () => {
    it('reads the order in the address', async () => {
      answers(orderIn(Placed, { id: 7 }));
      const harness = await RouterTestingHarness.create();
      await harness.navigateByUrl('/orders/7');
      fixture = harness.fixture;
      host = harness.fixture.nativeElement as HTMLElement;
      await settle();

      expect(api.getOrderDetails).toHaveBeenCalledWith({ orderId: 7 });
      expect(pageText()).toContain('Order #7');
    });

    it('says that it is loading, with the way back already there', async () => {
      const pending = new Subject<OrderDetailResponse>();
      api.getOrderDetails.mockReturnValue(pending);
      await open();

      expect(pageText()).toContain('Loading your order');
      expect(linkTo('Back to your orders')).toBe('/orders');

      pending.next(orderIn(Placed));
      pending.complete();
      await settle();
      expect(pageText()).not.toContain('Loading your order');
      expect(headline()).toBe('Cairo Grill has your order');
    });

    it('shows the dishes, the address and the total of the server', async () => {
      await show(orderIn(Placed));

      expect(pageText()).toContain('Order #35');
      expect(pageText()).toContain('2 × Mixed Grill Plate EGP 370');
      expect(pageText()).toContain('1 × Chicken Shawarma EGP 95');
      expect(pageText()).toContain('You pay in cash EGP 485');
      expect(pageText()).toContain('14, 26 July Street');
      expect(pageText()).toContain('Floor 3, Cairo');
      expect(linkTo('Back to your orders')).toBe('/orders');
    });

    it('says once that a new order was placed', async () => {
      TestBed.inject(PlacedOrderNoticeStore).record(35);
      await show(orderIn(Placed));

      const notice = host.querySelector('[data-testid="order-placed"]');
      expect(textOf(notice)).toContain('Order placed');
      expect(notice?.getAttribute('role')).toBe('status');

      fixture.destroy();
      await open();
      expect(host.querySelector('[data-testid="order-placed"]')).toBeNull();
    });

    it.each(['35', 'not-a-number'])('can’t find an order that isn’t there (%s), and doesn’t offer to try again', async (id) => {
      answers(refusal(404, AppErrorCode.OrderNotFound));
      await open(id);

      expect(pageText()).toContain('We can’t find this order');
      expect(pageText()).toContain('It may belong to another account.');
      expect(linkTo('See your orders')).toBe('/orders');
      expect(button('Try again')).toBeUndefined();
      expect(api.getOrderDetails).toHaveBeenCalledTimes(id === '35' ? 1 : 0);
    });

    it('offers to try again when it didn’t load', async () => {
      answers(offline, orderIn(Placed));
      await open();

      expect(pageText()).toContain('We couldn’t load this order');
      expect(pageText()).toContain('Check your connection and try again.');

      await press('Try again');
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(headline()).toBe('Cairo Grill has your order');
    });

    it('only reads when it is opened again', async () => {
      await show(orderIn(Placed));
      fixture.destroy();
      await open();

      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(api.cancelOrder).not.toHaveBeenCalled();
    });
  });

  // Spec test 36
  describe('each status', () => {
    it.each([
      [Placed, 'Cairo Grill has your order', 'Waiting for them to say yes', 0, ['Accepted', 'Cooking', 'On the way', 'At your door']],
      [Accepted, 'Cairo Grill said yes!', 'They’ll start cooking soon', 1, ['Accepted 8:14', 'Cooking', 'On the way', 'At your door']],
      [Preparing, 'Cairo Grill is cooking your food', 'Since 8:16', 2, ['Accepted 8:14', 'Cooking 8:16', 'On the way', 'At your door']],
      [ReadyForPickup, 'Your food is ready', 'Waiting for an agent', 2, ['Accepted 8:14', 'Ready 8:33', 'On the way', 'At your door']],
      [OnTheWay, 'Omar is bringing your food', 'Left the kitchen at 8:35', 3, ['Accepted 8:14', 'Cooking 8:16', 'On the way 8:35', 'At your door']],
    ] as const)('%s has its sentence, segments and times', async (status, title, detail, segments, stages) => {
      await show(orderIn(status));

      expect(headline()).toBe(title);
      expect(pageText()).toContain(detail);
      expect(filledSegments()).toBe(segments);
      expect(stageLine()).toEqual(stages);
      expect(pageText()).not.toContain(NOT_PAID);
    });

    it('shows no time for a stage the kitchen skipped', async () => {
      await show(orderIn(OnTheWay, { timeline: { ...onTheWayTimes, preparingAt: null } }));

      expect(stageLine()).toEqual(['Accepted 8:14', 'Cooking', 'On the way 8:35', 'At your door']);
    });

    it.each([
      [Preparing, 'Since'],
      [OnTheWay, 'Left the kitchen'],
    ])('leaves the time out of the sentence when nobody recorded one (%s)', async (status, words) => {
      await show(orderIn(status, { timeline: noTimes }));

      expect(pageText()).not.toContain(words);
      expect(pageText()).not.toMatch(/\d:\d\d/);
    });

    it('says how much cash to have ready only while the food is on the way', async () => {
      await show(orderIn(OnTheWay));
      expect(pageText()).toContain('Have EGP 485 ready');
      expect(pageText()).toContain('You pay Omar in cash.');
      fixture.destroy();

      await show(orderIn(ReadyForPickup));
      expect(pageText()).not.toContain('Have EGP');
    });

    it('speaks of "your agent" when the name is missing', async () => {
      await show(orderIn(OnTheWay, { deliveryAgentFirstName: null }));

      expect(headline()).toBe('Your agent is bringing your food');
      expect(pageText()).toContain('You pay your agent in cash.');
      expect(pageText()).not.toContain('null');
    });

    it('stays neutral about a status it doesn’t know, and keeps asking', async () => {
      await show(orderIn(Placed, { status: 'FutureStatus' as CustomerOrderStatus }));

      expect(headline()).toBe('Cairo Grill has your order');
      expect(pageText()).not.toContain('FutureStatus');
      expect(pageText()).not.toContain('Waiting for them to say yes');
      expect(button('Cancel this order')).toBeUndefined();
      await advance(10_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
    });
  });

  // Spec test 38
  describe('Ready', () => {
    it.each([
      ['Waiting for Omar to collect it', { deliveryAgentAssigned: true, deliveryAgentFirstName: 'Omar' }],
      ['Waiting for your agent to collect it', { deliveryAgentAssigned: true, deliveryAgentFirstName: null }],
      ['Waiting for an agent', { deliveryAgentAssigned: false }],
    ])('says who comes for the food: %s', async (words, agent) => {
      await show(orderIn(ReadyForPickup, agent));

      expect(headline()).toBe('Your food is ready');
      expect(textOf(host.querySelector('[data-testid="order-detail"]'))).toBe(words);
    });
  });

  // Spec test 39, the green half
  describe('Delivered', () => {
    const GREETING = 'Bel hana wel shefa!';

    it('wishes a good meal and says who brought it', async () => {
      await show(orderIn(Delivered));

      expect(headline()).toBe(GREETING);
      expect(pageText()).toContain('Omar brought it at 8:44.');
      expect(pageText()).toContain('You paid EGP 485');
      expect(filledSegments()).toBe(4);
    });

    it('stops being green two hours after the food arrived, also while the page stays open', async () => {
      await show(orderIn(Delivered)); // 8:46, two minutes after the food arrived
      await advance(118 * 60_000 - 1000);
      expect(headline()).toBe(GREETING);

      await advance(1000);
      expect(pageText()).not.toContain(GREETING);
      expect(pageText()).toContain('Mixed Grill Plate');
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);
    });

    it.each([
      ['it arrived yesterday', { ...onTheWayTimes, deliveredAt: new Date(2026, 11, 22, 20, 44).toISOString() }],
      ['nobody recorded when', onTheWayTimes],
    ])('isn’t green when %s', async (_, timeline) => {
      await show(orderIn(Delivered, { timeline }));

      expect(pageText()).not.toContain(GREETING);
      expect(pageText()).toContain('Mixed Grill Plate');
      expect(pageText()).toContain('EGP 485');
    });
  });

  // Spec test 40
  describe('endings', () => {
    const { Customer, Restaurant, Admin, System } = CancellationActor;
    const Code = FulfillmentReasonCode;

    it.each([
      [Rejected, Restaurant, Code.ItemsUnavailable, 'Cairo Grill can’t take this order', 'Some of the dishes ran out.'],
      [Cancelled, Restaurant, Code.KitchenIssue, 'Cairo Grill had to cancel', 'There was a problem in the kitchen.'],
      [Cancelled, Customer, Code.ChangedMind, 'You cancelled this order', 'You changed your mind.'],
      [Cancelled, Admin, Code.NoDeliveryAgentAvailable, 'Otlob had to cancel this order', 'There was no agent to bring it.'],
      [Cancelled, System, Code.AcceptanceTimeout, 'This order was cancelled', 'The kitchen didn’t say yes in time.'],
    ] as const)('%s by %s (%s) says why, and that nothing was paid', async (status, cancelledBy, reasonCode, title, why) => {
      await show(orderIn(status, { cancelledBy, reasonCode }));

      expect(headline()).toBe(title);
      expect(pageText()).toContain(why);
      expect(pageText()).toContain(NOT_PAID);
      expect(pageText()).toContain('Total EGP 485');
      expect(pageText()).not.toContain('You pay in cash');
      expect(linkTo('Back to the market')).toBe('/restaurants');
    });

    it('a failed delivery says why and nothing about money', async () => {
      await show(orderIn(DeliveryFailed, { reasonCode: Code.CustomerUnreachable }));

      expect(headline()).toBe('Omar couldn’t deliver your order');
      expect(pageText()).toContain('Nobody answered at the door.');
      expect(pageText()).not.toMatch(/paid|You pay/);
      expect(linkTo('Back to the market')).toBe('/restaurants');
    });

    it('never shows a reason code, and has a sentence for every one', async () => {
      const neutral = 'Something got in the way this time.';
      const reasonFor = async (reasonCode: FulfillmentReasonCode | null): Promise<string> => {
        await show(orderIn(Cancelled, { cancelledBy: Admin, reasonCode }));
        const reason = textOf(host.querySelector('[data-testid="order-detail"]'));
        fixture.destroy();
        return reason;
      };

      const own = Object.values(Code).filter((code) => code !== Code.Other && code !== Code.SuspectedFraud);
      const sentences = new Set<string>();
      for (const code of own) {
        const sentence = await reasonFor(code);
        expect(sentence).toMatch(/^[A-Z].+\.$/);
        expect(sentence).not.toContain(code);
        sentences.add(sentence);
      }
      expect(sentences.size).toBe(own.length);
      expect(sentences).not.toContain(neutral);

      for (const code of [Code.Other, Code.SuspectedFraud, 'FutureReason' as FulfillmentReasonCode, null]) {
        expect(await reasonFor(code)).toBe(neutral);
      }
    });

    it.each([
      ['nowhere', noTimes, 0],
      ['accepted', acceptedTimes, 1],
      ['cooking', cookingTimes, 2],
      ['ready, without a time for cooking', { ...acceptedTimes, readyAt: tonight(20, 30) }, 2],
      ['on the way', onTheWayTimes, 3],
    ])('the ring shows how far it got: %s', async (_, timeline, segments) => {
      await show(orderIn(Cancelled, { cancelledBy: Restaurant, timeline }));

      expect(filledSegments()).toBe(segments);
      expect(host.querySelector('[data-testid="order-ring"] [data-centre="cross"]')).not.toBeNull();
    });
  });

  describe('polling', () => {
    let visibility: DocumentVisibilityState = 'visible';
    const setVisibility = async (state: DocumentVisibilityState): Promise<void> => {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
      await settle();
    };

    beforeEach(() => {
      visibility = 'visible';
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    });
    afterEach(() => Reflect.deleteProperty(document, 'visibilityState'));

    it('asks every interval and stops when the order is over', async () => {
      answers(orderIn(Accepted), orderIn(OnTheWay), orderIn(Delivered));
      await open();
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);

      await advance(9_999);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(headline()).toBe('Omar is bringing your food');

      await advance(10_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);
      await advance(120_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);
    });

    it.each([Rejected, Cancelled, DeliveryFailed])('doesn’t ask again after an ending (%s)', async (status) => {
      await show(orderIn(status));
      await advance(120_000);

      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);
    });

    it('pauses while the tab is hidden and stops when the page is gone', async () => {
      await show(orderIn(Preparing));

      await setVisibility('hidden');
      await advance(60_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);

      await setVisibility('visible');
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      await advance(10_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);

      fixture.destroy();
      await vi.advanceTimersByTimeAsync(60_000);
      visibility = 'hidden';
      document.dispatchEvent(new Event('visibilitychange'));
      visibility = 'visible';
      document.dispatchEvent(new Event('visibilitychange'));
      await vi.advanceTimersByTimeAsync(60_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);
    });

    // Spec test 44
    it('after a lost connection keeps the last state with its time, and backs off 10, 20, 40, 60 s', async () => {
      answers(orderIn(Accepted), offline, offline, offline, offline, orderIn(Preparing));
      await open(); // 8:46
      expect(pageText()).not.toContain('Not up to date');

      await advance(10_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      for (const [delay, calls] of [
        [20_000, 3],
        [40_000, 4],
        [60_000, 5],
        [60_000, 6],
      ] as const) {
        expect(headline()).toBe('Cairo Grill said yes!');
        expect(pageText()).toContain('Not up to date since 8:46');
        expect(pageText()).toContain('Trying again by itself.');
        await advance(delay - 1);
        expect(api.getOrderDetails).toHaveBeenCalledTimes(calls - 1);
        await advance(1);
        expect(api.getOrderDetails).toHaveBeenCalledTimes(calls);
      }

      expect(pageText()).not.toContain('Not up to date');
      expect(headline()).toBe('Cairo Grill is cooking your food');
      await advance(10_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(7);
    });

    it('stops when the order can’t be found any more', async () => {
      answers(orderIn(Placed), refusal(404, AppErrorCode.OrderNotFound));
      await open();
      await advance(10_000);

      expect(pageText()).toContain('We can’t find this order');
      await advance(300_000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
    });

    it('announces a new status politely and once, never the first one', async () => {
      answers(orderIn(Accepted), orderIn(Accepted), orderIn(ReadyForPickup), orderIn(ReadyForPickup));
      await open();
      const live = host.querySelector('[aria-live="polite"]');
      expect(live).not.toBeNull();
      const announced: string[] = [];
      const observer = new MutationObserver(() => announced.push(textOf(live)));
      if (live) observer.observe(live, { childList: true, characterData: true, subtree: true });

      for (let i = 0; i < 4; i += 1) await advance(10_000);
      observer.disconnect();

      expect(announced).toEqual(['Your food is ready. Waiting for an agent']);
    });

    it('never moves the focus', async () => {
      answers(orderIn(Placed), orderIn(Placed), orderIn(Accepted));
      await open();
      const back = host.querySelector<HTMLElement>('a[aria-label="Back to your orders"]');
      back?.focus();

      await advance(10_000);
      expect(document.activeElement).toBe(back);
      await advance(10_000);
      expect(headline()).toBe('Cairo Grill said yes!');
      expect(document.activeElement).toBe(back);
    });

    it('leaves the keyboard on the page when the button under it goes away', async () => {
      answers(orderIn(Placed), orderIn(Accepted));
      await open();
      button('Cancel this order')?.focus();
      await advance(10_000);

      expect(button('Cancel this order')).toBeUndefined();
      expect(document.activeElement).toBe(host.querySelector('h1'));
    });
  });

  // Spec test 37
  describe('cancelling', () => {
    const TOO_LATE = 'Cairo Grill already said yes, so you can’t cancel any more.';
    const cancelledByMe = orderIn(Cancelled, { cancelledBy: CancellationActor.Customer });
    const cancelResponse = { orderId: 35, status: Cancelled, reasonCode: null, cancelledAt: tonight(20, 46) };

    const sheet = (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]');
    const inSheet = (): HTMLElement => {
      const found = sheet();
      if (!found) throw new Error('no sheet');
      return found;
    };
    const confirmButton = (): HTMLButtonElement | undefined => button('Cancel the order', inSheet());
    const confirm = (): Promise<void> => press('Cancel the order', inSheet());
    const choose = async (reason: string): Promise<void> => {
      const label = Array.from(inSheet().querySelectorAll('label')).find((l) => textOf(l).startsWith(reason));
      label?.querySelector('input')?.click();
      await settle();
    };
    const writeNote = async (note: string): Promise<void> => {
      const field = inSheet().querySelector('textarea');
      if (!field) throw new Error('no note');
      field.value = note;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    };
    const openSheet = async (): Promise<void> => {
      await show(orderIn(Placed));
      await press('Cancel this order');
    };

    it.each(Object.values(CustomerOrderStatus))('is there only while the kitchen hasn’t answered (%s)', async (status) => {
      await show(orderIn(status));

      expect(button('Cancel this order') !== undefined).toBe(status === Placed);
      expect(pageText().includes('Free until Cairo Grill says yes.')).toBe(status === Placed);
    });

    it('asks first, with three reasons and the focus on "Keep it"', async () => {
      await openSheet();

      expect(textOf(inSheet().querySelector('h2'))).toBe('Cancel this order?');
      expect(textOf(inSheet())).toContain(NOT_PAID);
      const reasons = Array.from(inSheet().querySelectorAll('label'));
      expect(reasons.map(textOf)).toEqual([
        'I changed my mind',
        'I ordered by mistake',
        'Another reason Needs a short note',
      ]);
      expect(reasons.map((label) => label.querySelector('input')?.checked)).toEqual([true, false, false]);
      expect(document.activeElement).toBe(button('Keep it', inSheet()));

      await press('Keep it', inSheet());
      expect(sheet()).toBeNull();
      expect(api.cancelOrder).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(button('Cancel this order'));
    });

    it('sends the reason once, however often the button is pressed', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(new Subject());
      await choose('I ordered by mistake');
      await confirm();

      expect(confirmButton()?.disabled).toBe(true);
      confirmButton()?.click();
      await settle();
      expect(api.cancelOrder.mock.calls).toEqual([
        [{ orderId: 35, cancelOrderBody: { reasonCode: FulfillmentReasonCode.OrderedByMistake, note: null } }],
      ]);
    });

    it('needs a note of at most 500 characters for another reason', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(new Subject());
      await choose('Another reason');
      expect(textOf(inSheet())).toContain('0/500');
      expect(inSheet().querySelector('[role="alert"]')).toBeNull();

      await confirm();
      expect(textOf(inSheet().querySelector('[role="alert"]'))).toContain('Tell us why');
      await writeNote('x'.repeat(501));
      expect(textOf(inSheet())).toContain('501/500');
      await confirm();
      expect(api.cancelOrder).not.toHaveBeenCalled();

      await writeNote('x'.repeat(500));
      await confirm();
      expect(api.cancelOrder).toHaveBeenCalledWith({
        orderId: 35,
        cancelOrderBody: { reasonCode: FulfillmentReasonCode.Other, note: 'x'.repeat(500) },
      });
    });

    it('closes the sheet and shows the cancelled order, with the focus on its headline', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(of(cancelResponse));
      answers(cancelledByMe);
      await confirm();

      expect(sheet()).toBeNull();
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(headline()).toBe('You cancelled this order');
      expect(button('Cancel this order')).toBeUndefined();
      expect(document.activeElement).toBe(host.querySelector('h1'));
    });

    it('believes the answer to the cancel when the order can’t be read after it', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(of(cancelResponse));
      answers(offline);
      await confirm();

      expect(sheet()).toBeNull();
      expect(headline()).toBe('You cancelled this order');
      expect(button('Cancel this order')).toBeUndefined();
    });

    it('explains a 409 and shows the new state', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(throwError(() => refusal(409, AppErrorCode.OrderNoLongerCancellable)));
      answers(orderIn(Accepted));
      await confirm();

      expect(textOf(inSheet())).toContain(TOO_LATE);
      expect(confirmButton()?.disabled).toBe(true);
      expect(headline()).toBe('Cairo Grill said yes!');
    });

    it('explains a 409 also when the new state can’t be read', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(throwError(() => refusal(409, AppErrorCode.OrderNoLongerCancellable)));
      answers(offline);
      await confirm();

      expect(textOf(inSheet())).toContain('Cairo Grill already answered, so you can’t cancel any more.');
      expect(confirmButton()?.disabled).toBe(true);
    });

    it('says so when the kitchen refused the order in the meantime', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(throwError(() => refusal(409, AppErrorCode.OrderNoLongerCancellable)));
      answers(orderIn(Rejected, { reasonCode: FulfillmentReasonCode.RestaurantBusy }));
      await confirm();

      expect(textOf(inSheet())).toContain('Cairo Grill can’t take this order, so there is nothing left to cancel.');
      expect(textOf(inSheet())).not.toContain(TOO_LATE);
      expect(headline()).toBe('Cairo Grill can’t take this order');
    });

    it('allows another try after a conflict while the kitchen still hasn’t answered', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(throwError(() => refusal(409, AppErrorCode.ConcurrencyConflict)));
      await confirm();

      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(textOf(inSheet())).toContain('Your order changed at the same moment. Please try again.');
      expect(confirmButton()?.disabled).toBe(false);

      answers(orderIn(Accepted));
      await confirm();
      expect(api.cancelOrder).toHaveBeenCalledTimes(2);
      expect(textOf(inSheet())).toContain(TOO_LATE);
      expect(confirmButton()?.disabled).toBe(true);
    });

    it('notices while it is open that the kitchen said yes, and keeps the focus where it is', async () => {
      await openSheet();
      const focused = document.activeElement;
      answers(orderIn(Accepted));
      await advance(10_000);

      expect(textOf(inSheet())).toContain(TOO_LATE);
      expect(confirmButton()?.disabled).toBe(true);
      expect(document.activeElement).toBe(focused);
    });

    describe('when the answer gets lost', () => {
      beforeEach(async () => {
        await openSheet();
        api.cancelOrder.mockReturnValue(throwError(() => offline));
      });

      it('reads the order again and finds it cancelled', async () => {
        answers(cancelledByMe);
        await confirm();

        expect(sheet()).toBeNull();
        expect(headline()).toBe('You cancelled this order');
      });

      it('reads the order again and finds it still waiting', async () => {
        await confirm();

        expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
        expect(textOf(inSheet())).toContain('It isn’t cancelled yet. Please try again.');
        expect(confirmButton()?.disabled).toBe(false);
      });

      it('stops wondering once the order is read again and still waits', async () => {
        answers(offline);
        await confirm();
        expect(textOf(inSheet())).toContain('We don’t know yet if it was cancelled.');
        answers(orderIn(Placed));
        await advance(20_000);

        expect(textOf(inSheet())).toContain('It isn’t cancelled yet. Please try again.');
        expect(textOf(inSheet())).not.toContain('We don’t know yet');
      });

      it('doesn’t call it failed when the order can’t be read either', async () => {
        answers(offline, cancelledByMe);
        await confirm();

        expect(textOf(inSheet())).toContain('We don’t know yet if it was cancelled. We keep checking.');
        expect(textOf(inSheet())).not.toContain('couldn’t cancel');

        await advance(20_000);
        expect(textOf(inSheet())).toContain('You cancelled this order');
        expect(textOf(inSheet())).not.toContain('We don’t know yet');
        expect(confirmButton()?.disabled).toBe(true);
      });
    });

    it('says plainly that another refusal didn’t cancel it', async () => {
      await openSheet();
      api.cancelOrder.mockReturnValue(throwError(() => refusal(400, AppErrorCode.Unknown)));
      await confirm();

      expect(textOf(inSheet().querySelector('[role="alert"]'))).toBe('We couldn’t cancel your order. Please try again.');
      expect(confirmButton()?.disabled).toBe(false);
      expect(textOf(inSheet())).not.toContain('raw backend');
    });
  });
});
