import { Location } from '@angular/common';
import { TestBed } from '@angular/core/testing';
import { OwnerActiveOrderResponse, ProductResponse } from '@talabat/api-owner';
import { NEVER, Subject, of, throwError } from 'rxjs';

import { conflict, failure, now41, offline, order, reads } from '../testing/kitchen-orders';
import { CAIRO_GRILL, DOKKI, openOwnerApp } from '../testing/open-owner-app';

/** Rejecting and cancelling an order (specs/009 D16, D21 to D23; boards 31 and 39; test catalogue 23 to 25). */
describe('Saying no to an order', () => {
  type Setup = Parameters<typeof openOwnerApp>[0];
  type App = Awaited<ReturnType<typeof openOwnerApp>>;

  const REJECT = ['A dish ran out', 'Too busy right now', 'We are closing', 'Another reason'];
  const CANCEL = ['A dish ran out', 'A problem in the kitchen', 'Another reason'];
  const cooking = (changes: Partial<OwnerActiveOrderResponse> = {}): OwnerActiveOrderResponse =>
    order(35, {
      fulfillmentStatus: 'Preparing',
      customerFirstName: 'Mona',
      deliveryStatus: 'Assigned',
      deliveryAgentFirstName: 'Omar',
      ...changes,
    });
  const dish = (id: number, name: string, isAvailable = true): ProductResponse => ({
    id,
    name,
    description: 'Good',
    price: 95,
    isAvailable,
    imageUrl: null,
  });
  const MENU = [dish(9, 'Lentil Soup'), dish(2, 'Chicken Shawarma'), dish(1, 'Mixed Grill Plate')];

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    localStorage.clear();
  });

  async function openReject(setup: Partial<Setup> = {}): Promise<App> {
    const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), orders: () => of([order(41)]), ...setup });
    await app.goTo('/orders');
    await app.press('Can’t');
    return app;
  }
  async function openCancel(shown: OwnerActiveOrderResponse, setup: Partial<Setup> = {}): Promise<App> {
    const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), orders: () => of([shown]), ...setup });
    await app.goTo('/orders');
    await app.press(`More for order ${shown.id}`);
    const item = Array.from(document.querySelectorAll<HTMLElement>('[role="menuitem"]')).find((entry) =>
      entry.textContent.includes('Cancel this order'),
    );
    item?.click();
    await app.settle();
    return app;
  }

  const words = (app: App): string => app.dialog()?.textContent.replace(/\s+/g, ' ') ?? '';
  const title = (app: App): string | undefined => app.dialog()?.querySelector('h2')?.textContent.trim();
  const choices = (app: App): HTMLLabelElement[] =>
    Array.from(app.dialog()?.querySelectorAll('label') ?? []).filter((label) => label.querySelector('input[type="radio"]'));
  const choiceNames = (app: App): (string | undefined)[] =>
    choices(app).map((label) => label.querySelector('span span')?.textContent.trim());
  async function choose(app: App, name: string): Promise<void> {
    choices(app).find((label) => label.textContent.includes(name))?.click();
    await app.settle();
  }
  const note = (app: App) => app.dialog()?.querySelector('textarea');
  async function write(app: App, text: string): Promise<void> {
    const field = note(app);
    if (!field) throw new Error('there is no note');
    field.value = text;
    field.dispatchEvent(new Event('input', { bubbles: true }));
    await app.settle();
  }
  const alertIn = (app: App): string | undefined => app.dialog()?.querySelector('[role="alert"]')?.textContent.trim();

  describe('the reasons', () => {
    it('offers the four reasons to reject, with nothing chosen, and says who sees what', async () => {
      const app = await openReject();

      expect(title(app)).toBe('Can’t take order 41?');
      expect(words(app)).toContain('Salma sees the reason, never your note.');
      expect(choiceNames(app)).toEqual(REJECT);
      expect(app.dialog()?.querySelector('input:checked')).toBeNull();
      await app.press('Go back');
      expect(app.dialog()).toBeNull();
      expect(app.ordersApi.rejectOrder).not.toHaveBeenCalled();
    });

    it.each(['Accepted', 'Preparing', 'ReadyForPickup'] as const)('offers the three reasons to cancel an order that is %s', async (fulfillmentStatus) => {
      const app = await openCancel(cooking({ fulfillmentStatus }));

      expect(title(app)).toBe('Cancel order 35?');
      expect(words(app)).toContain('Omar is freed and Mona sees the reason, never your note.');
      expect(choiceNames(app)).toEqual(CANCEL);
      await app.press('Keep it');
      expect(app.dialog()).toBeNull();
      expect(app.ordersApi.cancelOrder).not.toHaveBeenCalled();
    });

    it('frees nobody when no agent has taken the order', async () => {
      const app = await openCancel(cooking({ deliveryStatus: 'PendingAssignment', deliveryAgentFirstName: null }));

      expect(words(app)).toContain('Mona sees the reason, never your note.');
      expect(words(app)).not.toContain('freed');
    });

    it.each([
      ['Too busy right now', 'RestaurantBusy'],
      ['We are closing', 'RestaurantClosing'],
    ])('rejects because "%s", once on a double tap, and the ticket leaves with the server', async (name, reasonCode) => {
      const answer = new Subject<unknown>();
      const app = await openReject({ orders: reads([order(41)], []), reject: () => answer });
      await choose(app, name);

      const send = app.findButton('Reject 41');
      send?.click();
      send?.click();
      await app.settle();
      expect(app.ordersApi.rejectOrder).toHaveBeenCalledExactlyOnceWith({
        orderId: 41,
        rejectOrderRequest: { reasonCode, note: null },
      });
      expect(app.root.querySelectorAll('article')).toHaveLength(1);

      answer.next({});
      answer.complete();
      await vi.waitFor(() => expect(app.dialog()).toBeNull());
      expect(app.root.querySelectorAll('article')).toHaveLength(0);
    });

    it('cancels because of a problem in the kitchen, with a note', async () => {
      const app = await openCancel(cooking());
      await choose(app, 'A problem in the kitchen');
      await write(app, '  The gas went out. ');

      await app.press('Cancel 35');

      expect(app.ordersApi.cancelOrder).toHaveBeenCalledExactlyOnceWith({
        orderId: 35,
        cancelOrderRequest: { reasonCode: 'KitchenIssue', note: 'The gas went out.' },
      });
      expect(app.dialog()).toBeNull();
    });

    it('asks for a reason, and for a note with another reason', async () => {
      const app = await openReject();
      await app.press('Reject 41');
      expect(alertIn(app)).toBe('Choose a reason.');

      await choose(app, 'Another reason');
      await write(app, '   ');
      await app.press('Reject 41');
      expect(alertIn(app)).toBe('Write a short note about what happened.');
      expect(app.ordersApi.rejectOrder).not.toHaveBeenCalled();

      await write(app, 'x'.repeat(501));
      expect(alertIn(app)).toBe('Keep the note to 500 characters.');
      await app.press('Reject 41');
      expect(app.ordersApi.rejectOrder).not.toHaveBeenCalled();

      await write(app, 'The street is closed');
      await app.press('Reject 41');
      expect(app.ordersApi.rejectOrder).toHaveBeenCalledExactlyOnceWith({
        orderId: 41,
        rejectOrderRequest: { reasonCode: 'Other', note: 'The street is closed' },
      });
    });
  });

  it('keeps the window busy until the board shows the result, and then puts the focus on the page', async () => {
    const slow = new Subject<OwnerActiveOrderResponse[]>();
    const app = await openReject({ orders: reads([order(41)], () => slow) });
    await choose(app, 'We are closing');

    await app.press('Reject 41');
    expect(app.findButton('Reject 41')?.disabled).toBe(true);

    slow.next([]);
    slow.complete();
    await app.settle();
    expect(app.dialog()).toBeNull();
    expect(document.activeElement).toBe(app.root.querySelector('h1'));
  });

  describe('when the person presses Back meanwhile, which closes every window', () => {
    async function leaveWhileSending(reason: string, answer: Subject<unknown>): Promise<App> {
      const app = await openOwnerApp({
        restaurants: () => of([CAIRO_GRILL]),
        orders: () => of([order(41)]),
        reject: () => answer,
        products: () => of(MENU),
      });
      // The app does this at its start; the test harness doesn't.
      app.router.setUpLocationChangeListener();
      await app.goTo('/menu');
      await app.goTo('/orders');
      await app.press('Can’t');
      await choose(app, reason);
      await write(app, 'No bread left');
      await app.press('Reject 41');
      TestBed.inject(Location).back();
      await vi.waitFor(() => expect(app.heading()).toBe('Menu'));
      expect(app.dialog()).toBeNull();
      return app;
    }

    it('opens the window again with the choice and the note after a failure', async () => {
      const answer = new Subject<unknown>();
      const app = await leaveWhileSending('Too busy right now', answer);

      answer.error(failure('Unknown', true));
      await vi.waitFor(() => expect(title(app)).toBe('Can’t take order 41?'));
      await app.settle();

      expect(alertIn(app)).toBe('That didn’t go through. Try again.');
      expect(app.dialog()?.querySelector<HTMLInputElement>('input:checked')?.value).toBe('RestaurantBusy');
      expect(note(app)?.value).toBe('No bread left');
    });

    it('still asks which dish ran out', async () => {
      const answer = new Subject<unknown>();
      const app = await leaveWhileSending('A dish ran out', answer);

      answer.next({});
      answer.complete();
      await vi.waitFor(() => expect(title(app)).toBe('Order 41 is rejected'));
      await app.settle();

      expect(words(app)).toContain('Which dish ran out?');

      // The window lies over the menu now, which must not keep the dish on.
      app.productsApi.getProducts.mockImplementation(() => of([dish(1, 'Mixed Grill Plate', false)]));
      app.dialog()?.querySelector<HTMLElement>('[role="switch"]')?.click();
      await app.settle();
      await app.press('Done');
      expect(app.root.querySelector('main [role="switch"]')?.getAttribute('aria-checked')).toBe('false');
    });
  });

  it('closes the window when this kitchen is not theirs any more', async () => {
    vi.useFakeTimers();
    const kitchens = [[CAIRO_GRILL], [DOKKI]];
    const app = await openReject({
      restaurants: () => of(kitchens.shift() ?? [DOKKI]),
      orders: reads([order(41)], () => throwError(() => failure('RestaurantNotFound')), []),
    });
    expect(app.dialog()).not.toBeNull();

    await vi.advanceTimersByTimeAsync(10_000);
    await app.settle();

    expect(app.dialog()).toBeNull();
  });

  describe('when it does not work', () => {
    it.each([
      ['the network fails', offline, 'That didn’t go through. Try again.'],
      ['the server refuses the note', () => throwError(() => failure('ReasonNoteTooLongException')), 'Keep the note to 500 characters.'],
    ])('keeps the choice and the note when %s', async (_name, reject, message) => {
      const app = await openReject({ reject });
      await choose(app, 'Another reason');
      await write(app, 'The street is closed');

      await app.press('Reject 41');

      expect(alertIn(app)).toBe(message);
      expect(words(app)).not.toContain('Raw title');
      expect(app.dialog()?.querySelector<HTMLInputElement>('input:checked')?.value).toBe('Other');
      expect(note(app)?.value).toBe('The street is closed');
      expect(document.activeElement).toBe(app.findButton('Reject 41'));
      expect(app.ordersApi.rejectOrder).toHaveBeenCalledOnce();

      await app.press('Reject 41');
      expect(app.ordersApi.rejectOrder).toHaveBeenCalledTimes(2);
    });

    it('can try again while the board itself is not up to date', async () => {
      const app = await openReject({ orders: reads([order(41)], offline), reject: offline });
      await choose(app, 'We are closing');

      await app.press('Reject 41');
      await app.press('Reject 41');

      expect(app.ordersApi.rejectOrder).toHaveBeenCalledTimes(2);
      expect(alertIn(app)).toBe('That didn’t go through. Try again.');
    });

    it('explains that someone was faster, and refreshes the board', async () => {
      const app = await openReject({
        orders: reads([order(41)], []),
        reject: conflict,
        order: () => of(now41({ fulfillmentStatus: 'Cancelled', cancelledBy: 'Customer' })),
      });
      await choose(app, 'We are closing');

      await app.press('Reject 41');

      expect(document.querySelectorAll('[role="dialog"]')).toHaveLength(1);
      expect(title(app)).toBe('Salma cancelled 41');
      expect(app.root.querySelectorAll('article')).toHaveLength(0);
    });
  });

  describe('which dish ran out', () => {
    async function rejectForDish(setup: Partial<Setup> = {}): Promise<App> {
      const app = await openReject({ orders: reads([order(41)], []), products: () => of(MENU), ...setup });
      await choose(app, 'A dish ran out');
      await app.press('Reject 41');
      return app;
    }
    const switches = (app: App): [string | null, string | null][] =>
      Array.from(app.dialog()?.querySelectorAll('[role="switch"]') ?? []).map((item) => [
        item.getAttribute('aria-label'),
        item.getAttribute('aria-checked'),
      ]);

    it('asks in the same window, with the dishes of the order, and Done changes nothing', async () => {
      const app = await rejectForDish();

      expect(app.ordersApi.rejectOrder).toHaveBeenCalledExactlyOnceWith({
        orderId: 41,
        rejectOrderRequest: { reasonCode: 'ItemsUnavailable', note: null },
      });
      expect(title(app)).toBe('Order 41 is rejected');
      expect(document.activeElement?.textContent.trim()).toBe('Order 41 is rejected');
      expect(words(app)).toContain('Which dish ran out? Turn it off, so nobody else orders it.');
      expect(app.productsApi.getProducts).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1 });
      expect(switches(app)).toEqual([
        ['Mixed Grill Plate', 'true'],
        ['Chicken Shawarma', 'true'],
      ]);

      await app.press('Done');
      expect(app.dialog()).toBeNull();
      expect(app.productsApi.markProductUnavailable).not.toHaveBeenCalled();
    });

    it('asks the same after a cancellation, and leaves out a dish that is no longer on the menu', async () => {
      const app = await openCancel(cooking(), { products: () => of([dish(2, 'Chicken Shawarma', false)]) });
      await choose(app, 'A dish ran out');
      await app.press('Cancel 35');

      expect(title(app)).toBe('Order 35 is cancelled');
      expect(switches(app)).toEqual([['Chicken Shawarma', 'false']]);
    });

    it('turns a dish off, and on again, only when the server confirms', async () => {
      const answer = new Subject<unknown>();
      const app = await rejectForDish({ turnOff: () => answer });

      await app.press('Mixed Grill Plate');
      expect(app.productsApi.markProductUnavailable).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, productId: 1 });
      expect(switches(app)[0]).toEqual(['Mixed Grill Plate', 'true']);
      answer.next({});
      answer.complete();
      await app.settle();
      expect(switches(app)[0]).toEqual(['Mixed Grill Plate', 'false']);

      await app.press('Mixed Grill Plate');
      expect(app.productsApi.markProductAvailable).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, productId: 1 });
      expect(switches(app)[0]).toEqual(['Mixed Grill Plate', 'true']);
    });

    it('leaves the switch as it was when it fails, and says so', async () => {
      const app = await rejectForDish({ turnOff: offline });

      await app.press('Mixed Grill Plate');

      expect(switches(app)[0]).toEqual(['Mixed Grill Plate', 'true']);
      expect(alertIn(app)).toBe('That didn’t go through. Try again.');
    });

    it('stays open until a switch has its answer, so a failure is never hidden', async () => {
      const answer = new Subject<unknown>();
      const app = await rejectForDish({ turnOff: () => answer });
      await app.press('Mixed Grill Plate');

      app.findButton('Done')?.click();
      app.dialog()?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
      await app.settle();
      expect(app.dialog()).not.toBeNull();

      answer.error(failure('Unknown', true));
      await app.settle();
      expect(alertIn(app)).toBe('That didn’t go through. Try again.');
      await app.press('Done');
      expect(app.dialog()).toBeNull();
    });

    it('says that it reads the menu, and can be closed meanwhile', async () => {
      const app = await openReject({ orders: reads([order(41)], []), products: () => NEVER });
      await choose(app, 'A dish ran out');

      // Not `press`: the app doesn't settle while the menu loads.
      app.findButton('Reject 41')?.click();
      await vi.waitFor(() =>
        expect(app.dialog()?.querySelector('[role="status"]')?.textContent).toContain('Loading the dishes'),
      );
      app.findButton('Done')?.click();
      await vi.waitFor(() => expect(app.dialog()).toBeNull());
    });

    it('reads the menu again after a failure', async () => {
      let read = 0;
      const app = await rejectForDish({ products: () => (read++ === 0 ? offline() : of(MENU)) });
      expect(alertIn(app)).toContain('We couldn’t load the dishes');

      await app.press('Try again');

      expect(switches(app)).toHaveLength(2);
      expect(document.activeElement?.textContent.trim()).toBe('Order 41 is rejected');
    });

    it('asks nothing when none of the dishes is on the menu any more', async () => {
      const app = await rejectForDish({ products: () => of([]) });

      expect(title(app)).toBe('Order 41 is rejected');
      expect(words(app)).not.toContain('Which dish ran out?');
      expect(words(app)).toContain('None of its dishes is on the menu any more.');
      expect(app.findButton('Done')).toBeDefined();
    });
  });
});
