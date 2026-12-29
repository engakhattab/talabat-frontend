import { TestBed } from '@angular/core/testing';
import { OwnerOrderHistoryResponse, OwnerOrderResponse } from '@talabat/api-owner';
import { NEVER, Observable, Subject, of } from 'rxjs';

import { NOW, offline, reads } from '../testing/kitchen-orders';
import { CAIRO_GRILL, openOwnerApp } from '../testing/open-owner-app';

/** Past orders (specs/009 D29; boards 33, 38 and 39; test catalogue 39 and 40). */
describe('Past orders', () => {
  type Setup = Parameters<typeof openOwnerApp>[0];
  type App = Awaited<ReturnType<typeof openOwnerApp>>;

  const past = (id: number, changes: Partial<OwnerOrderResponse> = {}): OwnerOrderResponse => ({
    id,
    restaurantId: 1,
    placedAt: new Date(2026, 11, 27, 21, 14).toISOString(),
    items: [
      { productId: 1, name: 'Mixed Grill Plate', quantity: 1, unitPrice: 185, lineTotal: 185 },
      { productId: 3, name: 'Lentil Soup', quantity: 1, unitPrice: 45, lineTotal: 45 },
    ],
    total: 230,
    fulfillmentStatus: 'HandedOver',
    customerFirstName: 'Dina',
    deliveryStatus: 'Delivered',
    deliveryAgentFirstName: 'Adel',
    cancelledBy: null,
    reasonCode: null,
    reasonNote: null,
    ...changes,
  });
  const ended = (id: number, changes: Partial<OwnerOrderResponse>): OwnerOrderResponse =>
    past(id, { fulfillmentStatus: 'Cancelled', deliveryStatus: null, deliveryAgentFirstName: null, ...changes });
  const NOUR = ended(14, {
    customerFirstName: 'Nour',
    placedAt: new Date(2026, 11, 28, 20, 20).toISOString(),
    cancelledBy: 'Restaurant',
    reasonCode: 'KitchenIssue',
    reasonNote: 'The gas went out and the grill was cold.',
  });

  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    localStorage.clear();
  });

  const pageOf = (items: OwnerOrderResponse[], page = 1, totalCount = items.length): Observable<OwnerOrderHistoryResponse> =>
    of({ items, page, pageSize: 20, totalCount });
  /** 58 orders, 20 a page, newest first. */
  const fiftyEight: Setup['history'] = ({ page = 1 }) =>
    pageOf(
      Array.from({ length: page === 3 ? 18 : 20 }, (_, index) => past(158 - (page - 1) * 20 - index)),
      page,
      58,
    );
  async function open(history: Setup['history'], setup: Partial<Setup> = {}): Promise<App> {
    const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), history, ...setup });
    await app.goTo('/history');
    return app;
  }

  const text = (element: Element | null | undefined): string =>
    element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const page = (app: App): string => text(app.root.querySelector('main'));
  const rows = (app: App): HTMLButtonElement[] => Array.from(app.root.querySelectorAll<HTMLButtonElement>('main li button'));
  const row = (app: App, id: number): HTMLButtonElement | undefined =>
    rows(app).find((entry) => text(entry).startsWith(`Order ${id}`));
  async function openOrder(app: App, id: number): Promise<string> {
    row(app, id)?.click();
    await app.settle();
    return text(app.dialog());
  }

  it('lists what the server sends, in its order, with how each one ended', async () => {
    const app = await open(() =>
      pageOf([
        NOUR,
        past(21),
        ended(19, { customerFirstName: 'Hala', fulfillmentStatus: 'Rejected', reasonCode: 'ItemsUnavailable' }),
        ended(17, { customerFirstName: 'Sara', cancelledBy: 'Customer', reasonCode: 'ChangedMind' }),
        ended(16, { cancelledBy: 'Admin', reasonCode: 'SuspectedFraud' }),
        ended(15, { cancelledBy: 'System', reasonCode: 'AcceptanceTimeout' }),
        ended(12, { placedAt: new Date(2025, 11, 22, 9, 5).toISOString() }),
      ]),
    );

    expect(app.restaurantsApi.getOrderHistory).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, page: 1, pageSize: 20 });
    const words = rows(app).map((entry) => text(entry));
    expect(words.map((entry) => entry.slice(0, 8))).toEqual(['Order 14', 'Order 21', 'Order 19', 'Order 17', 'Order 16', 'Order 15', 'Order 12']);
    for (const part of ['Nour', 'Today, 8:20 PM', 'You cancelled it', 'A problem in the kitchen']) expect(words[0]).toContain(part);
    for (const part of ['Dina', 'Yesterday, 9:14 PM', 'Handed over', 'Adel', 'EGP 230']) expect(words[1]).toContain(part);
    for (const part of ['You rejected it', 'A dish ran out']) expect(words[2]).toContain(part);
    for (const part of ['Customer cancelled', 'Changed their mind']) expect(words[3]).toContain(part);
    expect(words[4]).toContain('Control room cancelled');
    expect(words[5]).toContain('Nobody answered in time');
    expect(words[6]).toContain('22 December 2025, 9:05 AM');
  });

  it('goes through the pages with Older and Newer, and tells the real total', async () => {
    const app = await open(fiftyEight);
    expect(page(app)).toContain('1 to 20 of 58');
    expect(app.findButton('Newer')?.disabled).toBe(true);

    await app.press('Older');
    expect(app.restaurantsApi.getOrderHistory).toHaveBeenLastCalledWith({ restaurantId: 1, page: 2, pageSize: 20 });
    expect(page(app)).toContain('21 to 40 of 58');
    expect(row(app, 138)).toBeDefined();
    expect(row(app, 158)).toBeUndefined();

    await app.press('Older');
    expect(page(app)).toContain('41 to 58 of 58');
    expect(app.findButton('Older')?.disabled).toBe(true);

    await app.press('Newer');
    expect(page(app)).toContain('21 to 40 of 58');
  });

  it('keeps the page when the next one does not load, and says so', async () => {
    const app = await open((request) => (request.page === 2 ? offline() : (fiftyEight?.(request) ?? NEVER)));

    await app.press('Older');

    expect(page(app)).toContain('1 to 20 of 58');
    expect(row(app, 158)).toBeDefined();
    expect(text(app.root.querySelector('main [role="alert"]'))).toContain('That didn’t go through. Try again.');
    expect(app.findButton('Older')?.disabled).toBe(false);
  });

  it('asks once for a double tap', async () => {
    const answer = new Subject<OwnerOrderHistoryResponse>();
    const app = await open((request) => (request.page === 2 ? answer : (fiftyEight?.(request) ?? NEVER)));

    await app.press('Older');
    await app.press('Older');

    expect(app.restaurantsApi.getOrderHistory).toHaveBeenCalledTimes(2);
  });

  it('calls yesterday yesterday when the page is still open after midnight', async () => {
    const app = await open(() => pageOf([NOUR]));
    expect(text(row(app, 14))).toContain('Today, 8:20 PM');

    await vi.advanceTimersByTimeAsync(4 * 3_600_000);
    await app.settle();

    expect(text(row(app, 14))).toContain('Yesterday, 8:20 PM');
  });

  it('leaves the keyboard focus in a window that was opened while the next page loads', async () => {
    const answer = new Subject<OwnerOrderHistoryResponse>();
    const app = await open((request) => (request.page === 2 ? answer : (fiftyEight?.(request) ?? NEVER)));
    await app.press('Older');
    await openOrder(app, 158);
    const focused = document.activeElement;
    expect(app.dialog()?.contains(focused)).toBe(true);

    answer.next({ items: [past(138)], page: 2, pageSize: 20, totalCount: 58 });
    await app.settle();

    expect(document.activeElement).toBe(focused);
  });

  describe('one order', () => {
    it('shows its dishes, its total and who delivered it', async () => {
      const app = await open(() => pageOf([past(21)]));

      const words = await openOrder(app, 21);

      expect(words).toContain('Order 21');
      expect(words).toContain('Delivered by Adel');
      expect(words).toContain('Dina, yesterday, 9:14 PM');
      expect(words).toMatch(/1\s*Mixed Grill Plate\s*EGP 185.*1\s*Lentil Soup\s*EGP 45.*Total\s*EGP 230/);

      await app.press('Close');
      expect(app.dialog()).toBeNull();
    });

    it('shows who ended it, why, and the note the customer never sees', async () => {
      const app = await open(() => pageOf([NOUR]));

      const words = await openOrder(app, 14);

      expect(words).toContain('You cancelled it');
      expect(words).toContain('A problem in the kitchen');
      expect(words).toContain('The gas went out and the grill was cold.');
      expect(words).toContain('Nour can’t see this note.');
    });

    it('names the agent who had taken an order that was cancelled', async () => {
      const app = await open(() => pageOf([{ ...NOUR, deliveryStatus: 'Cancelled', deliveryAgentFirstName: 'Ramy' }]));

      expect(await openOrder(app, 14)).toContain('Ramy had taken this order');
    });

    it('does not say that a customer cannot see their own note', async () => {
      const app = await open(() =>
        pageOf([ended(17, { customerFirstName: 'Sara', cancelledBy: 'Customer', reasonCode: 'Other', reasonNote: 'Guests left' })]),
      );

      const words = await openOrder(app, 17);

      expect(words).toContain('Sara cancelled it');
      expect(words).toContain('Guests left');
      expect(words).not.toContain('can’t see this note');
    });

    it.each([
      ['OutForDelivery', 'Handed over to Adel'],
      ['Failed', 'Adel couldn’t deliver it'],
    ] as const)('tells the truth about a bag that is %s', async (deliveryStatus, words) => {
      const app = await open(() => pageOf([past(21, { deliveryStatus })]));

      expect(await openOrder(app, 21)).toContain(words);
    });
  });

  describe('without orders', () => {
    it('says that it loads', async () => {
      const app = await open(() => NEVER);
      expect(page(app)).toContain('Loading the past orders');
    });

    it('says that there are none yet', async () => {
      const app = await open(() => pageOf([]));

      expect(page(app)).toContain('No past orders yet');
      expect(app.findButton('Older')).toBeUndefined();
    });

    it('explains a failure, and reads again', async () => {
      const answers = [offline, () => pageOf([past(21)])];
      const app = await open(() => (answers.shift() ?? offline)());
      expect(text(app.root.querySelector('main [role="alert"]'))).toContain('We couldn’t load the past orders');

      await app.press('Try again');

      expect(row(app, 21)).toBeDefined();
    });
  });

  it('keeps the page with its buttons off while the connection is lost', async () => {
    const app = await open(fiftyEight, { orders: reads([], offline) });

    await vi.advanceTimersByTimeAsync(10_000);
    await app.settle();

    expect(row(app, 158)).toBeDefined();
    expect(app.findButton('Older')?.disabled).toBe(true);
  });

  it('reads the page on the screen again when the connection is back', async () => {
    const app = await open(fiftyEight, { orders: reads([], offline, []) });
    await app.press('Older');
    app.restaurantsApi.getOrderHistory.mockClear();

    await vi.advanceTimersByTimeAsync(10_000);
    await app.settle();
    expect(app.restaurantsApi.getOrderHistory).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(20_000);
    await app.settle();

    expect(app.restaurantsApi.getOrderHistory.mock.calls.map(([{ page }]) => page)).toEqual([2]);
  });
});
