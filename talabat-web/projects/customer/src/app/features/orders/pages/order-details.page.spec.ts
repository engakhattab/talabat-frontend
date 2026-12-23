import { Dialog } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import {
  CancellationActor,
  CustomerOrderStatus,
  FulfillmentReasonCode,
  OrderDetailResponse,
  OrderTimelineDto,
  OrdersApiService,
} from '@talabat/api-customer';
import { APP_CONFIG, AppConfig } from '@talabat/core-config';

import { CUSTOMER_POLL_INTERVALS, CustomerPollIntervals } from '../../../core/config/customer-poll-intervals';
import { NO_REASON } from '../components/cancel-order-dialog.component';
import { OrderDetailsPage } from './order-details.page';
import { AppError, AppErrorCode } from '../../../core/errors/app-error';

describe('OrderDetailsPage', () => {
  const pollIntervals: CustomerPollIntervals = { orderStatusPollMs: 10000, orderListPollMs: 20000 };
  const config: AppConfig = {
    identityAuthority: 'https://identity.example.test',
    apiBaseUrl: 'https://api.example.test',
    clientId: 'customer-spa',
    scopes: 'openid profile',
  };

  let fixture: ComponentFixture<OrderDetailsPage>;
  let component: OrderDetailsPage;
  let api: { getOrderDetails: ReturnType<typeof vi.fn>; cancelOrder: ReturnType<typeof vi.fn> };

  const money = (amount: number) => ({ amount, currency: 'EGP' });

  const noTimes: OrderTimelineDto = {
    acceptedAt: null,
    preparingAt: null,
    readyAt: null,
    onTheWayAt: null,
    deliveredAt: null,
    endedAt: null,
  };
  const acceptedTimes: OrderTimelineDto = { ...noTimes, acceptedAt: '2026-08-06T14:32:00Z' };
  const preparingTimes: OrderTimelineDto = { ...acceptedTimes, preparingAt: '2026-08-06T14:36:00Z' };
  const readyTimes: OrderTimelineDto = { ...preparingTimes, readyAt: '2026-08-06T14:50:00Z' };
  const onTheWayTimes: OrderTimelineDto = { ...readyTimes, onTheWayAt: '2026-08-06T14:55:00Z' };

  /** The times the API sends for an order in each status: a stage it never reached has none. */
  const timelines: Record<CustomerOrderStatus, OrderTimelineDto> = {
    [CustomerOrderStatus.Placed]: noTimes,
    [CustomerOrderStatus.Accepted]: acceptedTimes,
    [CustomerOrderStatus.Preparing]: preparingTimes,
    [CustomerOrderStatus.ReadyForPickup]: readyTimes,
    [CustomerOrderStatus.OnTheWay]: onTheWayTimes,
    [CustomerOrderStatus.Delivered]: { ...onTheWayTimes, deliveredAt: '2026-08-06T15:15:00Z' },
    [CustomerOrderStatus.Rejected]: { ...noTimes, endedAt: '2026-08-06T14:35:00Z' },
    [CustomerOrderStatus.Cancelled]: { ...noTimes, endedAt: '2026-08-06T14:35:00Z' },
    [CustomerOrderStatus.DeliveryFailed]: { ...onTheWayTimes, endedAt: '2026-08-06T15:15:00Z' },
  };

  const order: OrderDetailResponse = {
    id: 1042,
    customerId: 12,
    restaurantId: 5,
    restaurantName: 'Koshary Corner',
    status: CustomerOrderStatus.Placed,
    deliveryAgentAssigned: false,
    cancelledBy: null,
    reasonCode: null,
    placedAt: '2026-08-06T14:30:00Z',
    deliveryAddress: {
      street: '10 Talaat Harb',
      buildingNumber: '12',
      floor: '3',
      city: 'Cairo',
    },
    items: [
      { productName: 'Super Chicken Burger', unitPrice: money(150), quantity: 2, lineTotal: money(300), productId: 101 },
      { productName: 'Fries', unitPrice: money(50), quantity: 1, lineTotal: money(50), productId: 102 },
    ],
    total: money(350),
    timeline: noTimes,
    deliveryAgentFirstName: null,
  };

  /** A restaurant can cancel only an order it accepted before. */
  const cancelledByRestaurant: OrderTimelineDto = { ...acceptedTimes, endedAt: '2026-08-06T14:40:00Z' };

  /** From pickup on, an agent always has the order. */
  const withAgent: readonly CustomerOrderStatus[] = [
    CustomerOrderStatus.OnTheWay,
    CustomerOrderStatus.Delivered,
    CustomerOrderStatus.DeliveryFailed,
  ];

  /** The order in another status, with the times and the agent that go with it. */
  const withStatus = (
    status: CustomerOrderStatus,
    extra: Partial<OrderDetailResponse> = {},
  ): OrderDetailResponse => {
    const deliveryAgentAssigned = extra.deliveryAgentAssigned ?? withAgent.includes(status);
    return {
      ...order,
      status,
      deliveryAgentAssigned,
      deliveryAgentFirstName: deliveryAgentAssigned ? 'Omar' : null,
      timeline: timelines[status],
      ...extra,
    };
  };

  beforeEach(async () => {
    api = { getOrderDetails: vi.fn(), cancelOrder: vi.fn() };

    await TestBed.configureTestingModule({
      imports: [OrderDetailsPage],
      providers: [{ provide: OrdersApiService, useValue: api },
        { provide: APP_CONFIG, useValue: config },
        { provide: CUSTOMER_POLL_INTERVALS, useValue: pollIntervals }, provideRouter([])],
    }).compileComponents();
  });

  const createFixture = (orderId: string): ComponentFixture<OrderDetailsPage> => {
    const created = TestBed.createComponent(OrderDetailsPage);
    created.componentRef.setInput('orderId', orderId);
    created.detectChanges();
    component = created.componentInstance;
    fixture = created;
    return created;
  };

  it('binds route parameter orderId when navigated via router', async () => {
    const { RouterTestingHarness } = await import('@angular/router/testing');
    const { provideRouter, withComponentInputBinding } = await import('@angular/router');
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [OrderDetailsPage],
      providers: [
        { provide: OrdersApiService, useValue: api },
        { provide: APP_CONFIG, useValue: config },
        { provide: CUSTOMER_POLL_INTERVALS, useValue: pollIntervals },
        provideRouter([{ path: 'orders/:orderId', component: OrderDetailsPage }], withComponentInputBinding()),
      ],
    }).compileComponents();

    api.getOrderDetails.mockReturnValue(of(order));
    const harness = await RouterTestingHarness.create();
    const instance = await harness.navigateByUrl('/orders/7', OrderDetailsPage);
    harness.detectChanges();

    expect(api.getOrderDetails).toHaveBeenCalledWith({ orderId: 7 });
    expect(instance.viewState()).toBe('loaded');
  });

  it('extracts the order id from the route param and fetches order details', async () => {
    api.getOrderDetails.mockReturnValue(of(order));

    fixture = createFixture('1042');

    await Promise.resolve();
    fixture.detectChanges();

    expect(api.getOrderDetails).toHaveBeenCalledWith({ orderId: 1042 });
    expect(component.viewState()).toBe('loaded');
  });

  it('shows a loading skeleton while fetching', async () => {
    const pending = new Subject<OrderDetailResponse>();
    api.getOrderDetails.mockReturnValue(pending);

    fixture = createFixture('1042');

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Loading your order');

    pending.next(order);
    pending.complete();
    await Promise.resolve();
    fixture.detectChanges();
  });

  it('renders the order id, placement timestamp, and COD payment method', async () => {
    api.getOrderDetails.mockReturnValue(of(order));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(fixture.nativeElement.querySelector('h1').textContent?.trim()).toBe('Order Details');
    expect(text).toContain('Order #1042');
    expect(text).toContain('Cash on Delivery');
    expect(text).toContain('2026');
  });

  it('renders Back to orders and Back to restaurants navigation links', async () => {
    api.getOrderDetails.mockReturnValue(of(order));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    const anchors = Array.from(fixture.nativeElement.querySelectorAll('a')) as HTMLAnchorElement[];
    const backToOrders = anchors.find((a) => a.textContent?.includes('Back to orders'));
    const backToRestaurants = anchors.find((a) => a.textContent?.includes('Back to restaurants'));

    expect(backToOrders).toBeDefined();
    expect(backToOrders?.getAttribute('href')).toBe('/orders');
    expect(backToRestaurants).toBeDefined();
    expect(backToRestaurants?.getAttribute('href')).toBe('/restaurants');
  });

  it('renders the delivery address snapshot', async () => {
    api.getOrderDetails.mockReturnValue(of(order));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('10 Talaat Harb');
    expect(text).toContain('Building 12');
    expect(text).toContain('Floor 3');
    expect(text).toContain('Cairo');
  });

  it('renders line items with quantity, unit price, and line totals', async () => {
    api.getOrderDetails.mockReturnValue(of(order));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Super Chicken Burger');
    expect(text).toContain('2 × EGP\u00A0150.00');
    expect(text).toContain('Fries');
    expect(text).toContain('1 × EGP\u00A050.00');
  });

  it('renders the grand total from the server', async () => {
    api.getOrderDetails.mockReturnValue(of(order));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('EGP\u00A0350.00');
  });

  it('handles OrderNotFound by showing an order-not-found error without a retry', async () => {
    const notFound: AppError = {
      status: 404,
      code: AppErrorCode.OrderNotFound,
      title: 'Order not found',
      isNetworkError: false,
    };
    api.getOrderDetails.mockReturnValue(throwError(() => notFound));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('We could not find this order for your account.');
    expect(component.canRetry()).toBe(false);
  });

  it('shows an invalid-order error for a non-numeric order id', async () => {
    fixture = createFixture('not-a-number');
    await Promise.resolve();
    fixture.detectChanges();

    expect(api.getOrderDetails).not.toHaveBeenCalled();
    expect(fixture.nativeElement.textContent).toContain('Order not found');
  });

  it('offers a retry for transient errors', async () => {
    const network: AppError = {
      status: 0,
      code: AppErrorCode.Unknown,
      title: 'Cannot reach the server',
      isNetworkError: true,
    };
    api.getOrderDetails.mockReturnValueOnce(throwError(() => network));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    expect(component.canRetry()).toBe(true);

    api.getOrderDetails.mockReturnValueOnce(of(order));
    const retryButton = fixture.nativeElement.querySelector('tal-button button') as HTMLElement;
    retryButton.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
    expect(component.viewState()).toBe('loaded');
  });

  it('reload safety: re-rendering the page re-issues only the GET request', async () => {
    api.getOrderDetails.mockReturnValue(of(order));

    fixture = createFixture('1042');
    await Promise.resolve();
    fixture.detectChanges();

    fixture.destroy();

    const reloaded = createFixture('1042');
    await Promise.resolve();
    reloaded.detectChanges();

    expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
    expect(api.getOrderDetails).toHaveBeenNthCalledWith(2, { orderId: 1042 });
  });
  describe('status timeline and polling (T6)', () => {
    let visibility: DocumentVisibilityState = 'visible';

    const nth = <T,>(list: readonly T[], index: number): T => {
      const item = list[index];
      if (item === undefined) throw new Error(`missing item ${index}`);
      return item;
    };

    const setVisibility = (state: DocumentVisibilityState): void => {
      visibility = state;
      document.dispatchEvent(new Event('visibilitychange'));
    };

    const render = async (response: OrderDetailResponse): Promise<HTMLElement> => {
      api.getOrderDetails.mockReturnValue(of(response));
      fixture = createFixture('1042');
      await Promise.resolve();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };

    const advance = async (ms: number): Promise<void> => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
    };

    const steps = (root: HTMLElement): HTMLElement[] =>
      Array.from(root.querySelectorAll<HTMLElement>('[data-testid="order-stepper"] li'));

    const stepState = (step: HTMLElement): string | null => step.getAttribute('data-state');

    const networkError: AppError = {
      status: 0,
      code: AppErrorCode.Unknown,
      title: 'Cannot reach the server',
      isNetworkError: true,
    };

    const expectedReasonCopy: Partial<Record<FulfillmentReasonCode, string>> = {
      [FulfillmentReasonCode.RestaurantBusy]: 'The restaurant was too busy.',
      [FulfillmentReasonCode.ChangedMind]: 'You changed your mind.',
      [FulfillmentReasonCode.SuspectedFraud]: 'The order could not be verified.',
      [FulfillmentReasonCode.CustomerUnreachable]: "We couldn't reach you.",
    };
    const reasonCopy = (code: FulfillmentReasonCode): string => expectedReasonCopy[code] ?? code;

    beforeEach(() => {
      visibility = 'visible';
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => visibility,
      });
    });

    afterEach(() => {
      Reflect.deleteProperty(document, 'visibilityState');
      vi.useRealTimers();
    });

    const normalPath = [
      CustomerOrderStatus.Placed,
      CustomerOrderStatus.Accepted,
      CustomerOrderStatus.Preparing,
      CustomerOrderStatus.ReadyForPickup,
      CustomerOrderStatus.OnTheWay,
      CustomerOrderStatus.Delivered,
    ];

    it.each(normalPath.map((status, index) => [status, index] as const))(
      'details renders the stepper with done, current (aria-current=step) and pending steps for each normal status (%s)',
      async (status, index) => {
        const root = await render(withStatus(status));
        const all = steps(root);

        expect(all.map((step) => step.querySelector('[data-testid="step-label"]')?.textContent?.trim())).toEqual([
          'Placed',
          'Accepted',
          'Preparing',
          'Ready for pickup',
          'On the way',
          'Delivered',
        ]);
        // Gate finding G5 (D14 revised): Delivered is terminal, so its own step shows as done too.
        const terminal = status === CustomerOrderStatus.Delivered;
        all.forEach((step, position) => {
          const expected =
            position < index || (terminal && position === index)
              ? 'done'
              : position === index
                ? 'current'
                : 'pending';
          expect(stepState(step)).toBe(expected);
          expect(step.getAttribute('aria-current')).toBe(position === index ? 'step' : null);
        });
      },
    );

    it('Preparing shows as done once the order is ReadyForPickup or later', async () => {
      for (const status of [
        CustomerOrderStatus.ReadyForPickup,
        CustomerOrderStatus.OnTheWay,
        CustomerOrderStatus.Delivered,
      ]) {
        const root = await render(withStatus(status));
        expect(stepState(nth(steps(root), 2))).toBe('done');
        fixture.destroy();
      }

      const accepted = await render(withStatus(CustomerOrderStatus.Accepted));
      expect(stepState(nth(steps(accepted), 2))).toBe('pending');
    });

    it('placedAt is shown beside Placed and no other step has a time', async () => {
      const root = await render(withStatus(CustomerOrderStatus.OnTheWay));
      const all = steps(root);

      expect(nth(all, 0).querySelector('time')?.getAttribute('datetime')).toBe(order.placedAt);
      expect(nth(all, 0).textContent).toContain('2026');
      for (const step of all.slice(1)) {
        expect(step.querySelector('time')).toBeNull();
        expect(step.textContent).not.toMatch(/\d{1,2}:\d{2}/);
      }
    });

    it('Delivery Agent assigned shows under the current step when deliveryAgentAssigned is true', async () => {
      const root = await render(
        withStatus(CustomerOrderStatus.ReadyForPickup, { deliveryAgentAssigned: true }),
      );
      const current = nth(steps(root), 3);

      expect(current.textContent).toContain('Delivery Agent assigned');
      expect(root.textContent?.match(/Delivery Agent assigned/g)?.length).toBe(1);

      fixture.destroy();
      const unassigned = await render(withStatus(CustomerOrderStatus.ReadyForPickup));
      expect(unassigned.textContent).not.toContain('Delivery Agent assigned');
    });

    it('a Delivered order shows no "Delivery Agent assigned" line (G5)', async () => {
      const root = await render(withStatus(CustomerOrderStatus.Delivered, { deliveryAgentAssigned: true }));

      expect(root.textContent).not.toContain('Delivery Agent assigned');
    });

    it.each([
      [CustomerOrderStatus.Rejected, CancellationActor.Restaurant, FulfillmentReasonCode.RestaurantBusy, 'Rejected', 'The restaurant'],
      [CustomerOrderStatus.Cancelled, CancellationActor.Customer, FulfillmentReasonCode.ChangedMind, 'Cancelled', 'You cancelled this order'],
      [CustomerOrderStatus.Cancelled, CancellationActor.Admin, FulfillmentReasonCode.SuspectedFraud, 'Cancelled', 'Talabat'],
    ] as const)(
      'Rejected and Cancelled render the card with who cancelled and the reason, and no stepper (%s by %s)',
      async (status, actor, reason, title, who) => {
        const root = await render(withStatus(status, { cancelledBy: actor, reasonCode: reason }));
        const card = root.querySelector('[data-testid="order-stopped-card"]') as HTMLElement;

        expect(card).not.toBeNull();
        expect(card.textContent).toContain(title);
        expect(card.textContent).toContain(who);
        expect(card.textContent).toContain(reasonCopy(reason));
        expect(root.querySelector('[data-testid="order-stepper"]')).toBeNull();
      },
    );

    it('cancelledBy System renders "Cancelled automatically"', async () => {
      const root = await render(
        withStatus(CustomerOrderStatus.Cancelled, {
          cancelledBy: CancellationActor.System,
          reasonCode: FulfillmentReasonCode.AcceptanceTimeout,
        }),
      );

      expect(root.querySelector('[data-testid="order-stopped-card"]')?.textContent).toContain(
        'Cancelled automatically',
      );
    });

    it('DeliveryFailed renders the stepper up to On the way plus the failure marker and reason', async () => {
      const root = await render(
        withStatus(CustomerOrderStatus.DeliveryFailed, {
          deliveryAgentAssigned: true,
          reasonCode: FulfillmentReasonCode.CustomerUnreachable,
        }),
      );
      const all = steps(root);

      expect(all.slice(0, 5).map(stepState)).toEqual(['done', 'done', 'done', 'done', 'done']);
      expect(all).toHaveLength(6);
      expect(stepState(nth(all, 5))).toBe('failed');
      expect(nth(all, 5).getAttribute('aria-current')).toBe('step');
      expect(nth(all, 5).textContent).toContain('Delivery failed');
      expect(nth(all, 5).textContent).toContain(reasonCopy(FulfillmentReasonCode.CustomerUnreachable));
      expect(root.textContent).not.toContain('Delivered');
    });

    it('every FulfillmentReasonCode has customer copy; an unknown code renders "Other reason"', async () => {
      const seen = new Set<string>();
      for (const code of Object.values(FulfillmentReasonCode)) {
        const root = await render(
          withStatus(CustomerOrderStatus.Cancelled, {
            cancelledBy: CancellationActor.Restaurant,
            reasonCode: code,
            timeline: cancelledByRestaurant,
          }),
        );
        const reason = root.querySelector('[data-testid="order-reason"]')?.textContent?.trim() ?? '';
        expect(reason.length).toBeGreaterThan(0);
        if (code !== FulfillmentReasonCode.Other) expect(reason).not.toContain(code);
        seen.add(reason);
        fixture.destroy();
      }
      expect(seen.size).toBe(Object.values(FulfillmentReasonCode).length);

      const unknown = await render(
        withStatus(CustomerOrderStatus.Cancelled, {
          cancelledBy: CancellationActor.Restaurant,
          reasonCode: 'FutureReason' as FulfillmentReasonCode,
          timeline: cancelledByRestaurant,
        }),
      );
      expect(unknown.querySelector('[data-testid="order-reason"]')?.textContent?.trim()).toBe(
        'Other reason',
      );
    });

    it('details polls every orderStatusPollMs and stops at a terminal status', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      api.getOrderDetails
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.Accepted)))
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.OnTheWay)))
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.Delivered)));
      fixture = createFixture('1042');
      await advance(0);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);

      await advance(9999);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(fixture.nativeElement.textContent).toContain('On the way');

      await advance(10000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);

      await advance(120000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);
    });

    it('details pauses while the tab is hidden and stops on destroy', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      api.getOrderDetails.mockReturnValue(of(withStatus(CustomerOrderStatus.Preparing)));
      fixture = createFixture('1042');
      await advance(0);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);

      setVisibility('hidden');
      await advance(60000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);

      setVisibility('visible');
      await advance(0);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);

      await advance(10000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);

      fixture.destroy();
      await vi.advanceTimersByTimeAsync(60000);
      setVisibility('hidden');
      setVisibility('visible');
      await vi.advanceTimersByTimeAsync(60000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);
    });

    it('failed details poll keeps the order and backs off 10, 20, 40, 60s; success resets to 10s', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      api.getOrderDetails
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.Accepted)))
        .mockReturnValueOnce(throwError(() => networkError))
        .mockReturnValueOnce(throwError(() => networkError))
        .mockReturnValueOnce(throwError(() => networkError))
        .mockReturnValueOnce(throwError(() => networkError))
        .mockReturnValue(of(withStatus(CustomerOrderStatus.Preparing)));
      fixture = createFixture('1042');
      await advance(0);

      await advance(10000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(component.viewState()).toBe('loaded');
      expect(fixture.nativeElement.textContent).toContain('Order #1042');
      expect(fixture.nativeElement.textContent).toContain("Couldn't refresh");

      for (const [delay, calls] of [
        [20000, 3],
        [40000, 4],
        [60000, 5],
        [60000, 6],
      ] as const) {
        await advance(delay - 1);
        expect(api.getOrderDetails).toHaveBeenCalledTimes(calls - 1);
        await advance(1);
        expect(api.getOrderDetails).toHaveBeenCalledTimes(calls);
      }

      expect(fixture.nativeElement.textContent).not.toContain("Couldn't refresh");
      await advance(10000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(7);
    });

    it('OrderNotFound renders not-found and stops polling', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      const notFound: AppError = {
        status: 404,
        code: AppErrorCode.OrderNotFound,
        title: 'Order not found',
        isNetworkError: false,
      };
      api.getOrderDetails
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.Placed)))
        .mockReturnValue(throwError(() => notFound));
      fixture = createFixture('1042');
      await advance(0);

      await advance(10000);
      expect(fixture.nativeElement.textContent).toContain(
        'We could not find this order for your account.',
      );
      expect(component.canRetry()).toBe(false);

      await advance(300000);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
    });

    it('aria-live announces a status change, not the first load nor an unchanged poll', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      api.getOrderDetails
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.Accepted)))
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.Accepted)))
        .mockReturnValueOnce(of(withStatus(CustomerOrderStatus.OnTheWay)));
      fixture = createFixture('1042');
      await advance(0);
      const live = (): HTMLElement =>
        fixture.nativeElement.querySelector('[aria-live="polite"]') as HTMLElement;

      expect(live()).not.toBeNull();
      expect(live().textContent?.trim()).toBe('');

      await advance(10000);
      expect(live().textContent?.trim()).toBe('');

      await advance(10000);
      expect(live().textContent?.trim()).toBe('Your order is now On the way');
    });

    it('no hard-coded "Order confirmed" chip remains', async () => {
      const root = await render(withStatus(CustomerOrderStatus.Placed));

      expect(root.textContent).not.toContain('Order confirmed');
      expect(root.textContent).toContain('Cash on Delivery');
      expect(root.textContent).toContain('Koshary Corner');
    });
  });

  describe('customer cancel (T7)', () => {
    const accepted = "The restaurant already accepted your order — it can't be cancelled now";

    const cancelledByCustomer = withStatus(CustomerOrderStatus.Cancelled, {
      cancelledBy: CancellationActor.Customer,
      reasonCode: null,
    });

    const cancelResponse = {
      orderId: 1042,
      status: CustomerOrderStatus.Cancelled,
      reasonCode: null,
      cancelledAt: '2026-08-06T14:35:00Z',
    };

    const conflict = (code: AppErrorCode): AppError => ({
      status: 409,
      code,
      title: 'Conflict',
      isNetworkError: false,
    });

    const settle = async (): Promise<void> => {
      for (let i = 0; i < 4; i += 1) await Promise.resolve();
      fixture.detectChanges();
      TestBed.tick();
    };

    const render = async (response: OrderDetailResponse): Promise<HTMLElement> => {
      api.getOrderDetails.mockReturnValue(of(response));
      fixture = createFixture('1042');
      await settle();
      return fixture.nativeElement as HTMLElement;
    };

    const cancelButton = (): HTMLButtonElement | null =>
      fixture.nativeElement.querySelector('[data-testid="cancel-order"] button') as HTMLButtonElement | null;

    const dialog = (): HTMLElement | null =>
      document.querySelector<HTMLElement>('[data-testid="cancel-order-dialog"]');

    const inDialog = <T extends Element>(selector: string): T => {
      const found = dialog()?.querySelector<T>(selector) ?? null;
      if (found === null) throw new Error(`missing ${selector} in the cancel dialog`);
      return found;
    };

    const confirmButton = (): HTMLButtonElement =>
      inDialog<HTMLButtonElement>('[data-testid="cancel-confirm"] button');
    const keepButton = (): HTMLButtonElement => inDialog<HTMLButtonElement>('[data-testid="cancel-keep"] button');
    const reasonRadio = (value: string): HTMLInputElement =>
      inDialog<HTMLInputElement>(`input[type="radio"][value="${value}"]`);

    const openDialog = async (): Promise<void> => {
      const button = cancelButton();
      if (button === null) throw new Error('missing Cancel order button');
      button.click();
      await settle();
    };

    const chooseReason = async (value: string): Promise<void> => {
      reasonRadio(value).click();
      await settle();
    };

    const typeNote = async (text: string): Promise<void> => {
      const note = inDialog<HTMLTextAreaElement>('textarea');
      note.value = text;
      note.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    };

    const confirm = async (): Promise<void> => {
      confirmButton().click();
      await settle();
    };

    afterEach(() => {
      TestBed.inject(Dialog).closeAll();
      vi.useRealTimers();
    });

    it.each(Object.values(CustomerOrderStatus))(
      'Cancel order button shows only while status is Placed (%s)',
      async (status) => {
        await render(withStatus(status));

        if (status === CustomerOrderStatus.Placed) {
          expect(cancelButton()?.textContent).toContain('Cancel order');
        } else {
          expect(cancelButton()).toBeNull();
        }
      },
    );

    it('dialog opens with Prefer not to say selected, Keep order focused and no validation message', async () => {
      await render(withStatus(CustomerOrderStatus.Placed));
      await openDialog();

      expect(dialog()).not.toBeNull();
      expect(dialog()?.textContent).toContain('You can cancel until the restaurant accepts your order.');
      expect(reasonRadio(NO_REASON).checked).toBe(true);
      expect(reasonRadio(FulfillmentReasonCode.ChangedMind).checked).toBe(false);
      expect(reasonRadio(FulfillmentReasonCode.OrderedByMistake)).not.toBeNull();
      expect(reasonRadio(FulfillmentReasonCode.Other)).not.toBeNull();
      expect(document.activeElement).toBe(keepButton());
      expect(dialog()?.querySelector('[role="alert"]')).toBeNull();
      expect(confirmButton().disabled).toBe(false);
    });

    it('Prefer not to say sends reasonCode null', async () => {
      await render(withStatus(CustomerOrderStatus.Placed));
      api.cancelOrder.mockReturnValue(new Subject());
      await openDialog();
      await confirm();

      expect(api.cancelOrder).toHaveBeenCalledWith({
        orderId: 1042,
        cancelOrderBody: { reasonCode: null, note: null },
      });
    });

    it('Other requires a note, counts to 500 and blocks submit above 500', async () => {
      await render(withStatus(CustomerOrderStatus.Placed));
      api.cancelOrder.mockReturnValue(new Subject());
      await openDialog();
      await chooseReason(FulfillmentReasonCode.Other);

      expect(dialog()?.textContent).toContain('0/500');
      expect(dialog()?.querySelector('[role="alert"]')).toBeNull();

      await confirm();
      expect(api.cancelOrder).not.toHaveBeenCalled();
      expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain('Tell us why');

      await typeNote('x'.repeat(501));
      expect(dialog()?.textContent).toContain('501/500');
      await confirm();
      expect(api.cancelOrder).not.toHaveBeenCalled();

      await typeNote('x'.repeat(500));
      expect(dialog()?.textContent).toContain('500/500');
      await confirm();
      expect(api.cancelOrder).toHaveBeenCalledWith({
        orderId: 1042,
        cancelOrderBody: { reasonCode: FulfillmentReasonCode.Other, note: 'x'.repeat(500) },
      });
    });

    it('confirm is disabled with a spinner while submitting (no double submit)', async () => {
      await render(withStatus(CustomerOrderStatus.Placed));
      api.cancelOrder.mockReturnValue(new Subject());
      await openDialog();
      await chooseReason(FulfillmentReasonCode.ChangedMind);
      await confirm();

      expect(confirmButton().disabled).toBe(true);
      expect(confirmButton().getAttribute('aria-busy')).toBe('true');
      confirmButton().click();
      await settle();
      expect(api.cancelOrder).toHaveBeenCalledTimes(1);
      expect(api.cancelOrder).toHaveBeenCalledWith({
        orderId: 1042,
        cancelOrderBody: { reasonCode: FulfillmentReasonCode.ChangedMind, note: null },
      });
    });

    it('success closes the dialog, refetches and shows the Cancelled card', async () => {
      const root = await render(withStatus(CustomerOrderStatus.Placed));
      api.cancelOrder.mockReturnValue(of(cancelResponse));
      api.getOrderDetails.mockReturnValue(of(cancelledByCustomer));
      await openDialog();
      await confirm();
      await settle();

      expect(dialog()).toBeNull();
      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(root.querySelector('[data-testid="order-stopped-card"]')?.textContent).toContain(
        'You cancelled this order',
      );
      expect(cancelButton()).toBeNull();
    });

    it('OrderNoLongerCancellable refetches and shows already accepted when the order left Placed', async () => {
      await render(withStatus(CustomerOrderStatus.Placed));
      api.cancelOrder.mockReturnValue(throwError(() => conflict(AppErrorCode.OrderNoLongerCancellable)));
      api.getOrderDetails.mockReturnValue(of(withStatus(CustomerOrderStatus.Accepted)));
      await openDialog();
      await confirm();
      await settle();

      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(dialog()?.textContent).toContain(accepted);
      expect(confirmButton().disabled).toBe(true);
    });

    it('ConcurrencyConflict refetches; still Placed allows retry, accepted shows already accepted', async () => {
      await render(withStatus(CustomerOrderStatus.Placed));
      api.cancelOrder.mockReturnValue(throwError(() => conflict(AppErrorCode.ConcurrencyConflict)));
      await openDialog();
      await confirm();
      await settle();

      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(dialog()).not.toBeNull();
      expect(dialog()?.textContent).not.toContain(accepted);
      expect(confirmButton().disabled).toBe(false);

      api.getOrderDetails.mockReturnValue(of(withStatus(CustomerOrderStatus.Accepted)));
      await confirm();
      await settle();

      expect(api.cancelOrder).toHaveBeenCalledTimes(2);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(3);
      expect(dialog()?.textContent).toContain(accepted);
      expect(confirmButton().disabled).toBe(true);
    });

    it('a poll that moves the order out of Placed while the dialog is open disables confirm with the already accepted message', async () => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
      await render(withStatus(CustomerOrderStatus.Placed));
      await openDialog();
      expect(confirmButton().disabled).toBe(false);

      api.getOrderDetails.mockReturnValue(of(withStatus(CustomerOrderStatus.Accepted)));
      await vi.advanceTimersByTimeAsync(10000);
      await settle();

      expect(api.getOrderDetails).toHaveBeenCalledTimes(2);
      expect(dialog()?.textContent).toContain(accepted);
      expect(confirmButton().disabled).toBe(true);
    });

    it('any other error keeps the dialog open with a generic message', async () => {
      await render(withStatus(CustomerOrderStatus.Placed));
      const offline: AppError = { status: 0, code: AppErrorCode.Unknown, title: 'Offline', isNetworkError: true };
      api.cancelOrder.mockReturnValue(throwError(() => offline));
      await openDialog();
      await confirm();
      await settle();

      expect(dialog()).not.toBeNull();
      expect(dialog()?.querySelector('[role="alert"]')?.textContent).toContain(
        "We couldn't cancel your order. Please try again.",
      );
      expect(confirmButton().disabled).toBe(false);
      expect(api.getOrderDetails).toHaveBeenCalledTimes(1);
    });
  });
});
