import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';

import {
  AddressesApiService,
  CartApiService,
  CatalogApiService,
  CustomerApiService,
  CustomerOrderStatus,
  OrderListResponse,
  OrderSummaryDto,
  OrdersApiService,
} from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { APP_CONFIG, AppConfig } from '@talabat/core-config';

import { CUSTOMER_POLL_INTERVALS, CustomerPollIntervals } from '../../../core/config/customer-poll-intervals';
import { OrdersPage } from './orders.page';
import { AppError, AppErrorCode } from '../../../core/errors/app-error';

describe('OrdersPage', () => {
  let fixture: ComponentFixture<OrdersPage>;
  let component: OrdersPage;
  const api = {
    getOrders: vi.fn(),
  };

  const pollIntervals: CustomerPollIntervals = { orderStatusPollMs: 10000, orderListPollMs: 20000 };
  const config: AppConfig = {
    identityAuthority: 'https://identity.example.test',
    apiBaseUrl: 'https://api.example.test',
    clientId: 'customer-spa',
    scopes: 'openid profile',
  };

  const money = (amount: number) => ({ amount, currency: 'EGP' });

  const order7: OrderSummaryDto = {
    id: 7,
    restaurantId: 5,
    restaurantName: 'Koshary Corner',
    status: CustomerOrderStatus.Placed,
    deliveryAgentAssigned: false,
    placedAt: '2026-08-06T14:30:00Z',
    itemCount: 2,
    total: money(350),
  };
  const order8: OrderSummaryDto = {
    id: 8,
    restaurantId: 5,
    restaurantName: 'Koshary Corner',
    status: CustomerOrderStatus.Delivered,
    deliveryAgentAssigned: true,
    placedAt: '2026-08-05T12:00:00Z',
    itemCount: 0,
    total: money(50),
  };

  const pageOneResponse: OrderListResponse = {
    items: [order7, order8],
    page: 1,
    pageSize: 10,
    totalCount: 13,
  };
  const pageTwoResponse: OrderListResponse = {
    items: [order8],
    page: 2,
    pageSize: 10,
    totalCount: 13,
  };
  const emptyResponse: OrderListResponse = {
    items: [],
    page: 1,
    pageSize: 10,
    totalCount: 0,
  };

  const waitForLoadedPage = async (page: number): Promise<void> => {
    await vi.waitFor(() => expect(component.orders.value()?.page).toBe(page));
    fixture.detectChanges();
  };

  beforeEach(async () => {
    api.getOrders.mockReset();

    await TestBed.configureTestingModule({
      imports: [OrdersPage],
      providers: [
        provideRouter([]),
        { provide: OrdersApiService, useValue: api },
        // Nobody is signed in here: what "Order again" does with the tray is in after-the-order.spec.ts.
        { provide: AuthStore, useValue: { isAuthenticated: signal(false), initialized: signal(true), user: signal(null) } },
        { provide: AddressesApiService, useValue: {} },
        { provide: CartApiService, useValue: {} },
        { provide: CatalogApiService, useValue: {} },
        { provide: CustomerApiService, useValue: {} },
        { provide: APP_CONFIG, useValue: config },
        { provide: CUSTOMER_POLL_INTERVALS, useValue: pollIntervals },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(OrdersPage);
    component = fixture.componentInstance;
  });

  it('shows a loading spinner while the order list request is pending', async () => {
    const pending = new Subject<OrderListResponse>();
    api.getOrders.mockReturnValue(pending);

    fixture.detectChanges();
    await vi.waitFor(() => expect(api.getOrders).toHaveBeenCalledOnce());
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Loading your orders');
    expect(api.getOrders).toHaveBeenCalledWith({ page: 1, pageSize: 10 });

    pending.next(pageOneResponse);
    pending.complete();
    await fixture.whenStable();
  });

  it('shows the number, the dishes and the total of each order, and the day of an earlier one', async () => {
    api.getOrders.mockReturnValue(of(pageOneResponse));

    fixture.detectChanges();
    await waitForLoadedPage(1);

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Order #7');
    expect(text).toContain('Order #8');
    expect(text).toContain('5 August');
    expect(text).toContain('2 dishes');
    expect(text).toContain('0 dishes');
    expect(text).toContain('EGP\u00A0350');
    expect(text).toContain('EGP\u00A050');
  });

  it('shows the empty state with a browse action when there are no orders', async () => {
    api.getOrders.mockReturnValue(of(emptyResponse));

    fixture.detectChanges();
    await waitForLoadedPage(1);

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('No orders yet');
    expect(text).toContain('Your first one will show up here.');
    expect(text).toContain('See who’s open');
  });

  it('shows the typed, user-safe error and retries the request', async () => {
    const networkError: AppError = {
      status: 0,
      code: AppErrorCode.Unknown,
      title: 'Cannot reach the server',
      isNetworkError: true,
    };
    api.getOrders.mockReturnValueOnce(throwError(() => networkError));
    api.getOrders.mockReturnValueOnce(of(pageOneResponse));

    fixture.detectChanges();
    await vi.waitFor(() => expect(component.ordersError()).toBeDefined());
    fixture.detectChanges();

    expect(component.ordersError()).toMatchObject(networkError);

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('We couldn’t load your orders');
    expect(alert.textContent).toContain('Check your connection and try again.');

    (alert.querySelector('button') as HTMLButtonElement).click();
    await waitForLoadedPage(1);

    expect(api.getOrders).toHaveBeenCalledTimes(2);
    expect(api.getOrders).toHaveBeenLastCalledWith({ page: 1, pageSize: 10 });
    expect(fixture.nativeElement.textContent).toContain('Order #7');
  });

  it('renders feature-owned copy for a known domain error without raw text', async () => {
    const domainError: AppError = {
      status: 409,
      code: AppErrorCode.RestaurantInactive,
      title: 'Suspension',
      detail: 'chain suspended correlation 9f31',
      isNetworkError: false,
    };
    api.getOrders.mockReturnValueOnce(throwError(() => domainError));

    fixture.detectChanges();
    await vi.waitFor(() => expect(component.ordersError()).toBeDefined());
    fixture.detectChanges();

    const alert = fixture.nativeElement.querySelector('[role="alert"]') as HTMLElement;
    expect(alert.textContent).toContain('We couldn’t load your orders');
    expect(alert.textContent).toContain('Please try again in a moment.');
    expect(alert.textContent).not.toContain('Suspension');
    expect(alert.textContent).not.toContain('chain suspended');
    expect(alert.textContent).not.toContain('9f31');
  });

  it('paginates: shows page context, disables boundaries, and refetches on navigation', async () => {
    api.getOrders.mockReturnValueOnce(of(pageOneResponse));
    api.getOrders.mockReturnValueOnce(of(pageTwoResponse));
    api.getOrders.mockReturnValueOnce(of(pageOneResponse));

    fixture.detectChanges();
    await waitForLoadedPage(1);

    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');

    const previous = fixture.nativeElement.querySelector(
      'button[aria-label="Previous page"]',
    ) as HTMLButtonElement;
    const next = fixture.nativeElement.querySelector(
      'button[aria-label="Next page"]',
    ) as HTMLButtonElement;
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);

    next.click();
    await waitForLoadedPage(2);

    expect(component.currentPage()).toBe(2);
    expect(api.getOrders).toHaveBeenLastCalledWith({ page: 2, pageSize: 10 });
    expect(fixture.nativeElement.textContent).toContain('Page 2 of 2');

    const previousAfter = fixture.nativeElement.querySelector(
      'button[aria-label="Previous page"]',
    ) as HTMLButtonElement;
    const nextAfter = fixture.nativeElement.querySelector(
      'button[aria-label="Next page"]',
    ) as HTMLButtonElement;
    expect(previousAfter.disabled).toBe(false);
    expect(nextAfter.disabled).toBe(true);

    previousAfter.click();
    await waitForLoadedPage(1);

    expect(component.currentPage()).toBe(1);
    expect(api.getOrders).toHaveBeenLastCalledWith({ page: 1, pageSize: 10 });
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');
  });

  it('resets to page 1 when a later page comes back empty', async () => {
    api.getOrders.mockReturnValueOnce(of(pageOneResponse));
    api.getOrders.mockReturnValueOnce(of({ ...emptyResponse, page: 2, totalCount: 3 }));
    api.getOrders.mockReturnValueOnce(of(pageOneResponse));

    fixture.detectChanges();
    await waitForLoadedPage(1);

    const next = fixture.nativeElement.querySelector(
      'button[aria-label="Next page"]',
    ) as HTMLButtonElement;
    next.click();

    await vi.waitFor(() => expect(component.currentPage()).toBe(1));
    await vi.waitFor(() => expect(api.getOrders).toHaveBeenCalledTimes(3));
    await waitForLoadedPage(1);

    expect(api.getOrders).toHaveBeenLastCalledWith({ page: 1, pageSize: 10 });
    expect(fixture.nativeElement.textContent).toContain('Order #7');
    expect(fixture.nativeElement.textContent).toContain('Page 1 of 2');
  });

  it('links each order card to its detail route', async () => {
    api.getOrders.mockReturnValue(of(pageOneResponse));

    fixture.detectChanges();
    await waitForLoadedPage(1);

    const anchors = fixture.nativeElement.querySelectorAll('li a');
    expect(anchors.length).toBe(2);
    expect((anchors[0] as HTMLAnchorElement).getAttribute('href')).toBe('/orders/7');
    expect((anchors[1] as HTMLAnchorElement).getAttribute('href')).toBe('/orders/8');
  });

  it('navigates to /restaurants when the empty-state action is pressed', async () => {
    const router = TestBed.inject(Router);
    const navigateByUrl = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    api.getOrders.mockReturnValue(of(emptyResponse));

    fixture.detectChanges();
    await waitForLoadedPage(1);

    expect(fixture.nativeElement.textContent).toContain('No orders yet');

    const browseButton = fixture.nativeElement.querySelector(
      'tal-empty-state button',
    ) as HTMLButtonElement;
    browseButton.click();

    expect(navigateByUrl).toHaveBeenCalledWith('/restaurants');
  });
  describe('status and polling (T6)', () => {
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

    // A poll calls resource.reload(); the loader starts during change detection, so settle
    // once more after it to render the outcome.
    const advance = async (ms: number): Promise<void> => {
      await vi.advanceTimersByTimeAsync(ms);
      fixture.detectChanges();
      await vi.advanceTimersByTimeAsync(0);
      fixture.detectChanges();
    };

    const activeResponse: OrderListResponse = { ...pageOneResponse, totalCount: 2 };
    const terminalResponse: OrderListResponse = {
      items: [
        order8,
        { ...order7, id: 9, status: CustomerOrderStatus.Cancelled },
        { ...order7, id: 10, status: CustomerOrderStatus.Rejected },
        { ...order7, id: 11, status: CustomerOrderStatus.DeliveryFailed },
      ],
      page: 1,
      pageSize: 10,
      totalCount: 4,
    };

    beforeEach(() => {
      visibility = 'visible';
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => visibility,
      });
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] });
    });

    afterEach(() => {
      fixture.destroy();
      Reflect.deleteProperty(document, 'visibilityState');
      vi.useRealTimers();
    });

    it('an order says where it is in a sentence, with the ring beside it', async () => {
      api.getOrders.mockReturnValue(
        of({
          ...activeResponse,
          items: [{ ...order7, status: CustomerOrderStatus.OnTheWay }, order8, { ...order8, id: 6, status: CustomerOrderStatus.Cancelled }],
        }),
      );
      fixture.detectChanges();
      await advance(0);

      const cards = Array.from(fixture.nativeElement.querySelectorAll('li')) as HTMLElement[];
      expect(cards).toHaveLength(3);
      expect(nth(cards, 0).textContent).toContain('Your food is on its way');
      expect(nth(cards, 0).textContent).toContain('Koshary Corner');
      expect(nth(cards, 1).textContent).toContain('Koshary Corner');

      const filled = (card: HTMLElement): number => card.querySelectorAll('[data-segment="filled"]').length;
      expect(cards.map(filled)).toEqual([3, 4, 0]);
    });

    it('list polls the current page every orderListPollMs while a non-terminal order is shown', async () => {
      api.getOrders.mockReturnValue(of(activeResponse));
      fixture.detectChanges();
      await advance(0);
      expect(api.getOrders).toHaveBeenCalledTimes(1);

      await advance(19999);
      expect(api.getOrders).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(api.getOrders).toHaveBeenCalledTimes(2);
      expect(api.getOrders).toHaveBeenLastCalledWith({ page: 1, pageSize: 10 });
      expect(fixture.nativeElement.textContent).not.toContain('Loading your orders');

      await advance(20000);
      expect(api.getOrders).toHaveBeenCalledTimes(3);
    });

    it('list does not poll when every shown order is terminal', async () => {
      api.getOrders.mockReturnValue(of(terminalResponse));
      fixture.detectChanges();
      await advance(0);

      await advance(300000);
      expect(api.getOrders).toHaveBeenCalledTimes(1);
    });

    it('list pauses while the tab is hidden and fetches immediately when it is visible again', async () => {
      api.getOrders.mockReturnValue(of(activeResponse));
      fixture.detectChanges();
      await advance(0);

      setVisibility('hidden');
      await advance(120000);
      expect(api.getOrders).toHaveBeenCalledTimes(1);

      setVisibility('visible');
      await advance(0);
      expect(api.getOrders).toHaveBeenCalledTimes(2);

      await advance(20000);
      expect(api.getOrders).toHaveBeenCalledTimes(3);
    });

    it('failed list poll keeps the orders, says since when they are old, and backs off to 60s', async () => {
      const networkError: AppError = {
        status: 0,
        code: AppErrorCode.Unknown,
        title: 'Cannot reach the server',
        isNetworkError: true,
      };
      api.getOrders
        .mockReturnValueOnce(of(activeResponse))
        .mockReturnValue(throwError(() => networkError));
      fixture.detectChanges();
      await advance(0);

      await advance(20000);
      expect(api.getOrders).toHaveBeenCalledTimes(2);
      expect(fixture.nativeElement.textContent).toContain('Order #7');
      expect(fixture.nativeElement.textContent).toMatch(/Not up to date since \d{1,2}:\d\d/);
      expect(fixture.nativeElement.querySelector('tal-error-state')).toBeNull();

      for (const [delay, calls] of [
        [40000, 3],
        [60000, 4],
        [60000, 5],
      ] as const) {
        await advance(delay - 1);
        expect(api.getOrders).toHaveBeenCalledTimes(calls - 1);
        await advance(1);
        expect(api.getOrders).toHaveBeenCalledTimes(calls);
      }
      expect(fixture.nativeElement.textContent).toContain('Order #7');
    });

    it('refresh button refetches the current page', async () => {
      api.getOrders.mockReturnValueOnce(of(pageOneResponse)).mockReturnValue(of(pageTwoResponse));
      fixture.detectChanges();
      await advance(0);

      (fixture.nativeElement.querySelector('button[aria-label="Next page"]') as HTMLButtonElement).click();
      await advance(0);
      expect(api.getOrders).toHaveBeenCalledTimes(2);

      const refresh = fixture.nativeElement.querySelector(
        'button[aria-label="Refresh orders"]',
      ) as HTMLButtonElement;
      expect(refresh).not.toBeNull();
      refresh.click();
      await advance(0);

      expect(api.getOrders).toHaveBeenCalledTimes(3);
      expect(api.getOrders).toHaveBeenLastCalledWith({ page: 2, pageSize: 10 });
    });
  });

  describe('cart and checkout polish (T8)', () => {
    it('the number of dishes reads "1 dish" and "2 dishes"', async () => {
      api.getOrders.mockReturnValue(
        of({ ...pageOneResponse, items: [{ ...order7, itemCount: 1 }, { ...order8, id: 9, itemCount: 2 }] }),
      );

      fixture.detectChanges();
      await waitForLoadedPage(1);

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('1 dish');
      expect(text).not.toContain('1 dishes');
      expect(text).toContain('2 dishes');
    });

    it('every money value uses the Money pipe in one format', async () => {
      api.getOrders.mockReturnValue(of(pageOneResponse));

      fixture.detectChanges();
      await waitForLoadedPage(1);

      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('EGP 350');
      expect(text).not.toMatch(/EGP(?! \d)/);
      expect(text).not.toContain('.00');
    });
  });
});
