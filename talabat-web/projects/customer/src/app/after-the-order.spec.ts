import {
  CancellationActor,
  CartResponse,
  CustomerOrderStatus,
  MenuResponse,
  OrderDetailResponse,
  OrderListResponse,
  OrderSummaryDto,
  OrderTimelineDto,
} from '@talabat/api-customer';
import { Observable, Subject, of, throwError } from 'rxjs';

import { AppErrorCode } from './core/errors/app-error';
import {
  AppOptions,
  TrayServer,
  closedMenu,
  egp,
  failure,
  lostAnswer,
  openApp,
  openMenu,
  pausedMenu,
  plate,
  sentOrder,
  shawarma,
  tawook,
} from './testing/customer-app';

/**
 * After an order, and around it (specs/008, tests 39 and 41 to 43): the receipt, "Order again", the list and the strip.
 * The routes, the shell, the pages and the stores are real; only the generated services and the auth store are doubles.
 */
type App = Awaited<ReturnType<typeof openApp>>;

const { Placed, Accepted, Preparing, ReadyForPickup, OnTheWay, Delivered, Rejected, Cancelled, DeliveryFailed } =
  CustomerOrderStatus;
const AGAIN = 'Order this again';

const line = (dish: typeof plate, quantity: number): OrderDetailResponse['items'][number] => ({
  productId: dish.id,
  productName: dish.name,
  quantity,
  unitPrice: egp(1),
  lineTotal: egp(quantity),
});
const twoDishes = [line(plate, 2), line(shawarma, 1)];
const minutesAgo = (minutes: number): string => new Date(Date.now() - minutes * 60_000).toISOString();

const past = (status: CustomerOrderStatus, extra: Partial<OrderDetailResponse> = {}): OrderDetailResponse => ({
  ...sentOrder,
  status,
  items: twoDishes,
  deliveryAgentAssigned: true,
  deliveryAgentFirstName: 'Omar',
  placedAt: new Date(2025, 11, 23, 20, 12).toISOString(),
  timeline: { ...sentOrder.timeline, deliveredAt: new Date(2025, 11, 23, 20, 44).toISOString() } satisfies OrderTimelineDto,
  ...extra,
});
const eaten = past(Delivered);

const row = (id: number, status: CustomerOrderStatus, restaurantName = 'Cairo Grill'): OrderSummaryDto => ({
  id,
  status,
  restaurantName,
  restaurantId: 7,
  total: egp(465),
  placedAt: new Date(2025, 11, 19, 20, 12).toISOString(),
  itemCount: 3,
  deliveryAgentAssigned: false,
});

const openOrder = (options: AppOptions = {}): Promise<App> =>
  openApp('/orders/35', { signedIn: true, order: eaten, ...options });

const page = (app: App): string => app.text(app.host.querySelector('main'));
const again = (app: App): HTMLButtonElement | undefined => app.button(AGAIN);
const isOff = (button: HTMLButtonElement | undefined): boolean =>
  button !== undefined && (button.disabled || button.getAttribute('aria-disabled') === 'true');
const added = (app: App): string[] =>
  app.tray.adds.map(({ restaurantId, productId, quantity }) => `${restaurantId}: ${quantity} × ${productId}`);
const linkTo = (app: App, name: string): string | null | undefined =>
  Array.from(app.host.querySelectorAll('a')).find((link) => app.nameOf(link) === name)?.getAttribute('href');

const forgetEverything = (): void => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.clear();
};
beforeEach(forgetEverything);
afterEach(forgetEverything);

describe('39: the receipt', () => {
  it('shows the dishes, what was paid, the door and who brought it', async () => {
    const app = await openOrder();

    expect(app.text(app.host.querySelector('h1'))).toBe('Receipt');
    expect(page(app)).toContain('Order #35 · 23 December 2025, 8:12 PM');
    expect(page(app)).toContain('2 × Mixed Grill Plate EGP 2');
    expect(page(app)).toContain('You paid in cash EGP 465');
    expect(page(app)).toContain('14, 26 July Street');
    expect(page(app)).toContain('Omar brought it at 8:44 PM');
    expect(app.host.querySelector('a[aria-label="Back to your orders"]')?.getAttribute('href')).toBe('/orders');
  });

  it('says nothing about a time or a name that nobody recorded', async () => {
    const app = await openOrder({ order: past(Delivered, { timeline: sentOrder.timeline, deliveryAgentFirstName: null }) });

    expect(app.text(app.host.querySelector('h1'))).toBe('Receipt');
    expect(page(app)).not.toContain('brought it');
  });
});

describe('41: "Order again"', () => {
  it('puts the dishes on the tray at today’s prices, opens it, and never sends', async () => {
    const app = await openOrder();
    await app.press(AGAIN);

    expect(app.url()).toBe('/cart');
    expect(added(app)).toEqual(['7: 2 × 101', '7: 1 × 102']);
    expect(page(app)).toContain('Mixed Grill Plate');
    expect(page(app)).not.toContain('on today');
    expect(app.checkout).not.toHaveBeenCalled();
  });

  it('adds a dish that has several lines once, with all of them', async () => {
    const app = await openOrder({ order: past(Delivered, { items: [line(plate, 2), line(shawarma, 1), line(plate, 3)] }) });
    await app.press(AGAIN);

    expect(added(app)).toEqual(['7: 5 × 101', '7: 1 × 102']);
  });

  it('adds to what is on the tray from the same kitchen, without a question', async () => {
    const app = await openOrder({ tray: new TrayServer().holds(7, plate.id, 1) });
    await app.press(AGAIN);

    expect(app.sheet()).toBeNull();
    expect(app.tray.quantityOf(plate.id)).toBe(3);
  });

  it('names a dish that ran out and one that left the menu, and adds the rest', async () => {
    const gone = { ...shawarma, id: 999, name: 'Liver Sandwich' };
    const app = await openOrder({ order: past(Delivered, { items: [line(plate, 1), line(tawook, 1), line(gone, 2)] }) });
    await app.press(AGAIN);

    expect(app.url()).toBe('/cart');
    expect(added(app)).toEqual(['7: 1 × 101']);
    expect(page(app)).toContain('Shish Tawook & Rice and Liver Sandwich aren’t on today');
    expect(page(app)).toContain('We put the rest on your tray, at today’s prices.');

    // It was news about that moment.
    await app.goTo('/restaurants');
    await app.goTo('/cart');
    expect(page(app)).not.toContain('on today');
  });

  it('names a dish that ran out while the others were being added', async () => {
    const app = await openOrder();
    app.tray.api.addCartItem.mockReturnValueOnce(throwError(() => failure(422, AppErrorCode.ProductUnavailable)));
    await app.press(AGAIN);

    expect(app.url()).toBe('/cart');
    expect(page(app)).toContain('Mixed Grill Plate isn’t on today');
    expect(app.tray.quantityOf(shawarma.id)).toBe(1);
  });

  it('leaves the tray alone when nothing is left to add, and says so', async () => {
    const tray = new TrayServer().holds(8, 501, 1);
    const app = await openOrder({ tray, order: past(Delivered, { items: [line(tawook, 1)] }) });
    await app.press(AGAIN);

    expect(app.url()).toBe('/orders/35');
    expect(app.sheet()).toBeNull();
    expect(page(app)).toContain('Nothing from this order is on today');
    expect(tray.quantityOf(501)).toBe(1);
  });

  describe('with another kitchen on the tray', () => {
    const elsewhere = (): TrayServer => new TrayServer().holds(8, 501, 2);

    it('asks once for the whole order, before anything changes', async () => {
      const app = await openOrder({ tray: elsewhere() });
      await app.press(AGAIN);

      expect(app.text(app.sheet())).toContain('You have 2 dishes from Nile Pizza.');
      expect(app.tray.adds).toEqual([]);

      await app.press('Start a Cairo Grill tray');
      await app.until(() => app.url() === '/cart');
      expect(app.sheet()).toBeNull();
      expect(app.tray.api.clearCart).toHaveBeenCalledTimes(1);
      expect(added(app)).toEqual(['7: 2 × 101', '7: 1 × 102']);
      expect(app.tray.quantityOf(501)).toBe(0);
    });

    it('keeps the other tray when everything ran out while the question was open', async () => {
      const app = await openOrder({ tray: elsewhere() });
      await app.press(AGAIN);
      const products = openMenu.products.map((dish) => ({ ...dish, isAvailable: false }));
      app.catalog.getRestaurantMenu.mockReturnValue(of({ ...openMenu, products }));
      await app.press('Start a Cairo Grill tray');
      await app.until(() => page(app).includes('Nothing from this order is on today'));

      expect(app.tray.api.clearCart).not.toHaveBeenCalled();
      expect(app.tray.quantityOf(501)).toBe(2);
    });

    it('changes nothing when the customer keeps the tray, or presses Escape', async () => {
      const app = await openOrder({ tray: elsewhere() });
      const answers = [
        () => app.press('Keep my Nile Pizza tray'),
        async () => {
          app.sheet()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
          await app.settle();
        },
      ];
      for (const answer of answers) {
        await app.press(AGAIN);
        expect(app.sheet()).not.toBeNull();
        await answer();

        expect(app.sheet()).toBeNull();
        expect(app.url()).toBe('/orders/35');
        expect(app.tray.adds).toEqual([]);
        expect(app.tray.api.clearCart).not.toHaveBeenCalled();
        expect(isOff(again(app))).toBe(false);
      }
    });
  });

  describe('never twice', () => {
    it('counts two quick taps as one', async () => {
      const app = await openOrder();
      again(app)?.click();
      again(app)?.click();
      await app.until(() => app.url() === '/cart');

      expect(app.tray.quantityOf(plate.id)).toBe(2);
      expect(app.tray.quantityOf(shawarma.id)).toBe(1);
    });

    it.each([
      ['the dish had arrived', true],
      ['the dish had not arrived', false],
    ])('finishes the rest after a connection lost half way: %s', async (_, arrived) => {
      const app = await openOrder({ tray: new TrayServer().holds(7, plate.id, 1) });
      const add = app.tray.api.addCartItem.getMockImplementation();
      app.tray.api.addCartItem
        .mockImplementationOnce((request) => add!(request))
        .mockImplementationOnce((request): Observable<CartResponse> => {
          if (arrived) add!(request);
          return throwError(() => lostAnswer);
        });
      await app.press(AGAIN);

      expect(app.url()).toBe('/orders/35');
      expect(page(app)).toContain('We couldn’t finish your tray');

      await app.press(AGAIN);
      expect(app.url()).toBe('/cart');
      expect(app.tray.quantityOf(plate.id)).toBe(3);
      expect(app.tray.quantityOf(shawarma.id)).toBe(1);
    });
  });

  it('doubles nothing when the lost dish arrives on an empty tray later', async () => {
    const app = await openOrder();
    app.tray.api.addCartItem.mockImplementationOnce(() => throwError(() => lostAnswer));
    await app.press(AGAIN);
    expect(page(app)).toContain('We couldn’t finish your tray');

    // The server was still working on it while the tray was read again.
    app.tray.holds(7, plate.id, 2);
    await app.press(AGAIN);

    expect(app.url()).toBe('/cart');
    expect(app.tray.quantityOf(plate.id)).toBe(2);
    expect(app.tray.quantityOf(shawarma.id)).toBe(1);
  });

  it('takes only a missing dish for one that isn’t on today, not every 404', async () => {
    const app = await openOrder();
    app.tray.addFailure = failure(404, AppErrorCode.ProfileNotCreated);
    await app.press(AGAIN);
    expect(page(app)).toContain('We couldn’t finish your tray');

    app.tray.addFailure = failure(404, AppErrorCode.ProductNotFound);
    await app.press(AGAIN);
    expect(page(app)).toContain('Nothing from this order is on today');
  });

  it('still says what is missing when the customer opens the tray before it is full', async () => {
    const first = new Subject<CartResponse>();
    const app = await openOrder({ order: past(Delivered, { items: [line(plate, 2), line(tawook, 1)] }) });
    app.tray.api.addCartItem.mockReturnValueOnce(first);
    await app.press(AGAIN);
    await app.goTo('/cart');
    app.tray.holds(7, plate.id, 2);
    first.next(app.tray.cart());
    first.complete();
    await app.settle();

    expect(app.url()).toBe('/cart');
    expect(page(app)).toContain('Shish Tawook & Rice isn’t on today');
  });

  it('says on the tray too that it could not be finished', async () => {
    const first = new Subject<CartResponse>();
    const app = await openOrder();
    app.tray.api.addCartItem.mockReturnValueOnce(first);
    await app.press(AGAIN);
    await app.goTo('/cart');
    first.error(lostAnswer);
    await app.settle();

    expect(page(app)).toContain('We couldn’t finish your tray');
  });

  it('says so when today’s menu can’t be read, and works the next time', async () => {
    const app = await openOrder();
    app.catalog.getRestaurantMenu.mockReturnValueOnce(throwError(() => lostAnswer));
    await app.press(AGAIN);

    expect(page(app)).toContain('We couldn’t read today’s menu');
    expect(app.tray.adds).toEqual([]);

    await app.press(AGAIN);
    expect(app.url()).toBe('/cart');
  });

  it('changes nothing while the last order has no clear answer', async () => {
    const app = await openApp('/cart', {
      signedIn: true,
      order: eaten,
      tray: new TrayServer().holds(7, plate.id, 1),
      checkout: () => throwError(() => lostAnswer),
    });
    await app.press('Send to the kitchen EGP 465');
    await app.goTo('/orders/35');
    await app.press(AGAIN);

    expect(app.tray.adds).toEqual([]);
    expect(page(app)).toContain('We don’t know yet if your last order was sent');
  });

  it('puts nothing on the tray of the next customer', async () => {
    const menu = new Subject<MenuResponse>();
    const app = await openOrder();
    app.catalog.getRestaurantMenu.mockReturnValueOnce(menu);
    await app.press(AGAIN);
    await app.signInAs('customer-2');
    menu.next(openMenu);
    menu.complete();
    await app.settle();

    expect(app.tray.adds).toEqual([]);
    expect(app.url()).toBe('/orders/35');
  });

  it('stops in the middle when the customer signs out', async () => {
    const first = new Subject<CartResponse>();
    const app = await openOrder();
    app.tray.api.addCartItem.mockReturnValueOnce(first);
    await app.press(AGAIN);
    await app.signInAs('customer-2');
    first.next(app.tray.cart());
    first.complete();
    await app.settle();

    expect(app.tray.api.addCartItem).toHaveBeenCalledTimes(1);
    expect(app.url()).toBe('/orders/35');
  });
});

describe('42: when there is no "Order again"', () => {
  const { Customer, Restaurant, Admin, System } = CancellationActor;

  it.each([
    ['a fresh delivery', past(Delivered, { timeline: { ...sentOrder.timeline, deliveredAt: minutesAgo(5) } }), true],
    ['the receipt', eaten, true],
    ['a failed delivery', past(DeliveryFailed), true],
    ['the customer’s own cancellation', past(Cancelled, { cancelledBy: Customer }), true],
    ['a refusal', past(Rejected, { cancelledBy: Restaurant }), false],
    ['a cancellation by the kitchen', past(Cancelled, { cancelledBy: Restaurant }), false],
    ['a cancellation by Otlob', past(Cancelled, { cancelledBy: Admin }), false],
    ['a cancellation by nobody', past(Cancelled, { cancelledBy: System }), false],
    ['an order that is being cooked', past(Preparing), false],
  ])('%s', async (_, order, offered) => {
    const app = await openOrder({ order });

    expect(again(app) !== undefined).toBe(offered);
    // No menu is read for a button that isn't there.
    if (!offered) expect(app.catalog.getRestaurantMenu).not.toHaveBeenCalled();
  });

  it('keeps the way back to the market beside it', async () => {
    const app = await openOrder({ order: past(DeliveryFailed) });
    expect(linkTo(app, 'Back to the market')).toBe('/restaurants');
  });

  it.each([
    ['closed', closedMenu, 'Cairo Grill is closed. Opens at 10:00 AM.'],
    ['paused', pausedMenu, 'Cairo Grill isn’t taking orders for now.'],
  ])('is off while the kitchen is %s, and says why', async (_, menu, why) => {
    const app = await openOrder({ menu: of(menu) });

    expect(isOff(again(app))).toBe(true);
    expect(page(app)).toContain(why);
    await app.press(AGAIN);
    expect(app.tray.adds).toEqual([]);
  });

  it('notices at the tap that the kitchen has opened since', async () => {
    const app = await openOrder({ menu: of(closedMenu) });
    expect(isOff(again(app))).toBe(true);
    app.catalog.getRestaurantMenu.mockReturnValue(of(openMenu));
    await app.press(AGAIN);
    await app.until(() => app.url() === '/cart');

    expect(app.tray.quantityOf(plate.id)).toBe(2);
  });

  it('notices at the tap that the kitchen has closed since', async () => {
    const app = await openOrder();
    app.catalog.getRestaurantMenu.mockReturnValue(of(closedMenu));
    await app.press(AGAIN);

    expect(app.tray.adds).toEqual([]);
    expect(app.url()).toBe('/orders/35');
    expect(page(app)).toContain('Cairo Grill is closed. Opens at 10:00 AM.');
    expect(isOff(again(app))).toBe(true);
  });
});

describe('the list of orders', () => {
  const openList = (items: readonly OrderSummaryDto[], options: AppOptions = {}): Promise<App> =>
    openApp('/orders', { signedIn: true, history: () => items, order: eaten, ...options });
  const rows = (app: App): string[] => Array.from(app.host.querySelectorAll('main li')).map((item) => app.text(item));

  it('puts what is on its way first, in a sentence, and the rest under "Earlier"', async () => {
    const app = await openList([
      row(40, Delivered, 'Olive & Thyme'),
      row(39, Preparing),
      row(38, Accepted, 'Nile Pizza'),
      row(37, Cancelled),
      row(36, Rejected),
      row(35, DeliveryFailed),
    ]);

    const [cooking, accepted, delivered, cancelled, rejected, failed] = rows(app);
    expect(cooking).toContain('Cairo Grill is cooking');
    expect(cooking).toContain('#39 · 3 dishes · EGP 465');
    expect(accepted).toContain('Nile Pizza said yes');
    expect(app.text(app.host.querySelector('main h2'))).toBe('Earlier');
    expect(delivered).toContain('Olive & Thyme');
    expect(delivered).toContain('19 December 2025 · 3 dishes');
    expect(cancelled).toContain('19 December 2025 · cancelled');
    expect(rejected).toContain('19 December 2025 · they couldn’t take it');
    expect(failed).toContain('19 December 2025 · it couldn’t be delivered');
  });

  it('offers "Order again" only after a delivery, also a failed one', async () => {
    const app = await openList([row(40, Delivered), row(39, Preparing), row(37, Cancelled), row(36, Rejected), row(35, DeliveryFailed)]);

    const offered = Array.from(app.host.querySelectorAll('main li'))
      .filter((item) => item.querySelector('button'))
      .map((item) => /#(\d+)/.exec(app.text(item))?.[1]);
    expect(offered).toEqual(['40', '35']);
    expect(app.catalog.getRestaurantMenu).not.toHaveBeenCalled();
  });

  it('orders again from a row: it reads the order first, and names on the tray what is missing', async () => {
    const app = await openList([row(35, Delivered)], { order: past(Delivered, { items: [line(plate, 2), line(tawook, 1)] }) });
    expect(app.orders.getOrderDetails).not.toHaveBeenCalled();
    await app.press('Order again from Cairo Grill, order #35');

    expect(app.orders.getOrderDetails).toHaveBeenCalledWith({ orderId: 35 });
    expect(app.url()).toBe('/cart');
    expect(added(app)).toEqual(['7: 2 × 101']);
    expect(page(app)).toContain('Shish Tawook & Rice isn’t on today');
  });

  it('says in the row why it didn’t work', async () => {
    const app = await openList([row(36, Delivered), row(35, Delivered)], { menu: of(closedMenu) });
    await app.press('Order again from Cairo Grill, order #35');

    expect(rows(app)[1]).toContain('Cairo Grill is closed. Opens at 10:00 AM.');
    expect(rows(app)[0]).not.toContain('closed');

    app.orders.getOrderDetails.mockReturnValueOnce(throwError(() => lostAnswer));
    await app.press('Order again from Cairo Grill, order #36');
    expect(rows(app)[0]).toContain('We couldn’t read this order');
    expect(app.tray.adds).toEqual([]);
  });
});

describe('43: the strip', () => {
  const strip = (app: App): HTMLAnchorElement | null => app.host.querySelector<HTMLAnchorElement>('a[data-testid="order-strip"]');
  const dot = (app: App): Element | null => app.host.querySelector('tal-tab-bar [data-testid="orders-dot"]');
  const inMarket = (history: () => readonly OrderSummaryDto[], options: AppOptions = {}): Promise<App> =>
    openApp('/restaurants', { signedIn: true, history, ...options });

  it('shows one active order above the tabs, and opens it', async () => {
    const app = await inMarket(() => [row(36, Delivered), row(35, Preparing)]);
    await app.until(() => strip(app));

    expect(app.text(strip(app))).toContain('Cairo Grill is cooking');
    expect(app.text(strip(app))).toContain('Order #35');
    expect(app.text(strip(app))).not.toContain('more');
    expect(strip(app)?.getAttribute('href')).toBe('/orders/35');
    expect(dot(app)).not.toBeNull();
  });

  it.each([
    [2, '+1 more'],
    [3, '+2 more'],
  ])('shows the newest of %i and "%s", and opens the list', async (count, more) => {
    const all = [row(37, Preparing), row(36, Accepted, 'Nile Pizza'), row(35, OnTheWay)].slice(0, count);
    const app = await inMarket(() => all);
    await app.until(() => strip(app));

    expect(app.text(strip(app))).toContain('Cairo Grill is cooking');
    expect(app.text(strip(app))).toContain(more);
    expect(strip(app)?.getAttribute('href')).toBe('/orders');
  });

  it.each([
    [Placed, 'Cairo Grill has your order'],
    [Accepted, 'Cairo Grill said yes'],
    [ReadyForPickup, 'Your food is ready'],
    [OnTheWay, 'Your food is on its way'],
    ['SomethingNew' as CustomerOrderStatus, 'Cairo Grill has your order'],
  ])('says %s in a sentence', async (status, words) => {
    const app = await inMarket(() => [row(35, status)]);
    await app.until(() => strip(app));
    expect(app.text(strip(app))).toContain(words);
  });

  it('isn’t there without an active order, and nobody asks again', async () => {
    const app = await inMarket(() => [row(35, Delivered)], { pollMs: 5 });
    await app.until(() => app.orders.getOrders.mock.calls.length > 0);
    await new Promise((resolve) => setTimeout(resolve, 60));
    await app.settle();

    expect(strip(app)).toBeNull();
    expect(dot(app)).toBeNull();
    expect(app.orders.getOrders).toHaveBeenCalledTimes(1);
  });

  it('follows the order until it is over', async () => {
    let status: CustomerOrderStatus = Accepted;
    const app = await inMarket(() => [row(35, status)], { pollMs: 20 });
    await app.until(() => strip(app));
    status = OnTheWay;
    await app.until(() => app.text(strip(app)).includes('Your food is on its way'));
    status = Delivered;
    await app.until(() => strip(app) === null);
    const asked = app.orders.getOrders.mock.calls.length;
    await new Promise((resolve) => setTimeout(resolve, 80));

    expect(app.orders.getOrders).toHaveBeenCalledTimes(asked);
  });

  it('isn’t brought back by an answer for a page that was left', async () => {
    const late = new Subject<OrderDetailResponse>();
    const app = await openApp('/restaurants', { signedIn: true, history: () => [] });
    app.orders.getOrderDetails.mockReturnValue(late);
    await app.goTo('/orders/35');
    await app.goTo('/restaurants');
    late.next(past(Preparing));
    late.complete();
    await app.settle();

    expect(strip(app)).toBeNull();
    expect(dot(app)).toBeNull();
  });

  it('keeps the last state when asking fails, with its time, until the next answer (D34)', async () => {
    const app = await inMarket(() => [row(35, Preparing)], { pollMs: 20 });
    await app.until(() => strip(app));
    const before = app.orders.getOrders.mock.calls.length;
    app.orders.getOrders.mockReturnValue(throwError(() => lostAnswer));
    await app.until(() => app.orders.getOrders.mock.calls.length > before);

    expect(app.text(strip(app))).toContain('Cairo Grill is cooking');
    expect(app.text(strip(app))).toMatch(/Not up to date since \d{1,2}:\d{2}/);

    app.orders.getOrders.mockReturnValue(of({ items: [row(35, Preparing)], page: 1, pageSize: 10, totalCount: 1 }));
    await app.until(() => !app.text(strip(app)).includes('Not up to date'));
  });

  it('asks nothing for a guest, or for a customer without a profile', async () => {
    const guest = await inMarket(() => [row(35, Preparing)], { signedIn: false });
    await guest.settle();
    expect(guest.orders.getOrders).not.toHaveBeenCalled();

    const fresh = await inMarket(() => [row(35, Preparing)], {
      profile: throwError(() => failure(404, AppErrorCode.ProfileNotCreated)),
    });
    await fresh.settle();
    expect(fresh.orders.getOrders).not.toHaveBeenCalled();
  });

  it('goes with the customer, and an answer for the one before doesn’t reach the next', async () => {
    const app = await inMarket(() => [row(35, Preparing)]);
    await app.until(() => strip(app));
    await app.signOut();
    expect(strip(app)).toBeNull();
    expect(dot(app)).toBeNull();

    const late = new Subject<OrderListResponse>();
    app.orders.getOrders.mockReturnValueOnce(late).mockReturnValue(of({ items: [], page: 1, pageSize: 10, totalCount: 0 }));
    await app.signInAs('customer-1');
    await app.until(() => app.orders.getOrders.mock.calls.length === 2);
    await app.signInAs('customer-2');
    late.next({ items: [row(35, Preparing)], page: 1, pageSize: 10, totalCount: 1 });
    await app.settle();
    expect(strip(app)).toBeNull();
  });

  it('shows an order that was just sent, without a reload', async () => {
    let history: readonly OrderSummaryDto[] = [];
    const app = await openApp('/restaurants', {
      signedIn: true,
      history: () => history,
      tray: new TrayServer().holds(7, plate.id, 2),
    });
    await app.until(() => app.orders.getOrders.mock.calls.length === 1);
    expect(strip(app)).toBeNull();

    await app.goTo('/cart');
    history = [row(35, Placed)];
    await app.press('Send to the kitchen EGP 465');
    expect(app.url()).toBe('/orders/35');
    await app.goTo('/restaurants');
    await app.until(() => strip(app));
    expect(app.text(strip(app))).toContain('Cairo Grill has your order');
  });

  it('stays away from the tray, the order, the list and a kitchen, and the list asks alone', async () => {
    const app = await inMarket(() => [row(35, Preparing)]);
    await app.until(() => strip(app));
    for (const url of ['/cart', '/orders/35', '/restaurants/7', '/orders']) {
      const before = app.orders.getOrders.mock.calls.length;
      await app.goTo(url);
      expect(strip(app)).toBeNull();
      expect(app.orders.getOrders).toHaveBeenCalledTimes(before + (url === '/orders' ? 1 : 0));
    }
    expect(dot(app)).not.toBeNull();
    await app.goTo('/restaurants');
    await app.until(() => strip(app));
  });

  it('leaves a wide screen to its header', async () => {
    const app = await inMarket(() => [row(35, Preparing)], { width: 1280 });
    await app.settle();
    expect(strip(app)).toBeNull();
    expect(app.orders.getOrders).not.toHaveBeenCalled();
  });
});
