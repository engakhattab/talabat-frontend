import { TestBed } from '@angular/core/testing';
import { OwnedRestaurantResponse, OwnerActiveOrderResponse, OwnerOrderResponse } from '@talabat/api-owner';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import { CAIRO_GRILL, DOKKI, detailsOf, openOwnerApp } from '../testing/open-owner-app';
import { OwnerError } from './core/errors/owner-error';

/** The order board (specs/009 D13 to D18, D23, D30, D31; boards 30, 31, 34, 38 and 39; test catalogue 14 to 22). */
describe('Order board', () => {
  /** 8:32 PM on the wall of the kitchen, as on the boards. */
  const NOW = new Date(2026, 11, 28, 20, 32, 0);
  const inSeconds = (seconds: number): string => new Date(NOW.getTime() + seconds * 1000).toISOString();

  type Setup = Parameters<typeof openOwnerApp>[0];
  type App = Awaited<ReturnType<typeof openOwnerApp>>;

  function order(id: number, changes: Partial<OwnerActiveOrderResponse> = {}): OwnerActiveOrderResponse {
    return {
      id,
      restaurantId: 1,
      placedAt: inSeconds(-120),
      acceptanceDeadline: inSeconds(480),
      items: [
        { productId: 1, name: 'Mixed Grill Plate', quantity: 1, unitPrice: 185, lineTotal: 185 },
        { productId: 2, name: 'Chicken Shawarma', quantity: 2, unitPrice: 95, lineTotal: 190 },
      ],
      total: 375,
      fulfillmentStatus: 'AwaitingRestaurant',
      customerFirstName: 'Salma',
      deliveryStatus: null,
      deliveryAgentFirstName: null,
      ...changes,
    };
  }

  const failure = (code: OwnerError['code'], isNetworkError = false): OwnerError => ({
    status: isNetworkError ? 0 : 409,
    code,
    title: 'Raw title',
    isNetworkError,
  });
  const offline = (): Observable<never> => throwError(() => failure('Unknown', true));
  const conflict = (): Observable<never> => throwError(() => failure('InvalidOrderFulfillmentStatusTransitionException'));

  let visibility: DocumentVisibilityState = 'visible';
  function setVisibility(state: DocumentVisibilityState): void {
    visibility = state;
    document.dispatchEvent(new Event('visibilitychange'));
  }

  beforeEach(() => {
    localStorage.clear();
    visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => visibility });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], now: NOW });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
    Reflect.deleteProperty(navigator, 'wakeLock');
    localStorage.clear();
  });

  async function openBoard(setup: Partial<Setup> = {}, url = '/orders'): Promise<App> {
    const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), ...setup });
    await app.goTo(url);
    return app;
  }

  async function wait(app: App, ms: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(ms);
    await app.settle();
  }

  function column(app: App, name: string): HTMLElement {
    const found = Array.from(app.root.querySelectorAll('section')).find(
      (section) => section.querySelector('h2')?.textContent.trim() === name,
    );
    if (!found) throw new Error(`there is no column "${name}"`);
    return found;
  }
  const numbers = (app: App, name: string): string[] =>
    Array.from(column(app, name).querySelectorAll('article h3')).map((heading) => heading.textContent.trim());
  const board = (app: App) => ({
    new: numbers(app, 'New'),
    kitchen: numbers(app, 'In the kitchen'),
    counter: numbers(app, 'On the counter'),
  });

  function ticket(app: App, id: number): HTMLElement {
    const found = Array.from(app.root.querySelectorAll('article')).find(
      (article) => article.querySelector('h3')?.textContent.trim() === `Order ${id}`,
    );
    if (!found) throw new Error(`there is no ticket ${id}`);
    return found;
  }
  function buttonOf(app: App, id: number, name: string): HTMLButtonElement {
    const found = Array.from(ticket(app, id).querySelectorAll('button')).find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent.trim()) === name,
    );
    if (!found) throw new Error(`ticket ${id} has no button "${name}"`);
    return found;
  }
  async function tap(app: App, id: number, name: string): Promise<void> {
    buttonOf(app, id, name).click();
    await app.settle();
  }
  const ringOf = (app: App, id: number): string | null | undefined =>
    ticket(app, id).querySelector('tal-order-ring svg')?.getAttribute('aria-label');
  const mainText = (app: App): string => app.root.querySelector('main')?.textContent ?? '';
  const strips = (app: App): string => app.root.querySelector('tal-strips')?.textContent ?? '';

  /** One answer per read, in order; the last one answers every read after it. */
  function reads(...answers: (OwnerActiveOrderResponse[] | (() => Observable<OwnerActiveOrderResponse[]>))[]) {
    let read = 0;
    return (): Observable<OwnerActiveOrderResponse[]> => {
      const answer = answers[Math.min(read++, answers.length - 1)] ?? [];
      return typeof answer === 'function' ? answer() : of(answer);
    };
  }

  describe('columns and tickets', () => {
    it('puts each status in its column with its ring, in the order of the server', async () => {
      const app = await openBoard({
        orders: () =>
          of([
            order(38, { fulfillmentStatus: 'ReadyForPickup' }),
            order(41),
            order(39, { fulfillmentStatus: 'Accepted' }),
            order(35, { fulfillmentStatus: 'Preparing' }),
            order(40),
          ]),
      });

      expect(board(app)).toEqual({
        new: ['Order 41', 'Order 40'],
        kitchen: ['Order 39', 'Order 35'],
        counter: ['Order 38'],
      });
      expect([41, 39, 35, 38].map((id) => ringOf(app, id))).toEqual([
        'Waiting for your answer',
        'Accepted',
        'Cooking',
        'Ready',
      ]);
      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1 });
    });

    it('shows the customer, the time, the dishes and the total the server sent', async () => {
      const app = await openBoard({ orders: () => of([order(41, { placedAt: inSeconds(-420), total: 370.5 })]) });

      const words = ticket(app, 41).textContent.replace(/\s+/g, ' ');
      expect(words).toContain('Salma');
      expect(words).toContain('8:25 PM');
      expect(words).toMatch(/1 ?Mixed Grill Plate/);
      expect(words).toMatch(/2 ?Chicken Shawarma/);
      expect(words).toContain('EGP 370.50');
    });

    it.each([
      ['Accepted', null, null, 'No agent yet'],
      ['Accepted', 'PendingAssignment', null, 'No agent yet'],
      ['Preparing', 'Assigned', 'Ramy', 'Ramy took this order'],
      ['Preparing', 'ArrivedAtRestaurant', 'Omar', 'Omar is at the counter'],
      ['ReadyForPickup', 'ArrivedAtRestaurant', 'Adel', 'Hand over bag 34'],
      ['ReadyForPickup', null, null, 'Leaves the board at pickup'],
    ] as const)('says how far the agent is: %s, %s', async (fulfillmentStatus, deliveryStatus, deliveryAgentFirstName, words) => {
      const app = await openBoard({
        orders: () => of([order(34, { fulfillmentStatus, deliveryStatus, deliveryAgentFirstName })]),
      });

      expect(ticket(app, 34).textContent).toContain(words);
    });

    it('chooses one column at a time where there is no room for three', async () => {
      const app = await openBoard({ orders: () => of([order(41), order(35, { fulfillmentStatus: 'Preparing' })]) });
      const choices = Array.from(app.root.querySelectorAll<HTMLButtonElement>('main button[aria-pressed]'));

      const visible = (name: string): boolean => getComputedStyle(column(app, name)).display !== 'none';

      expect(choices.map((choice) => choice.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
      expect([visible('New'), visible('In the kitchen')]).toEqual([true, false]);
      choices[1]?.click();
      await app.settle();

      expect(choices.map((choice) => choice.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
      expect([visible('New'), visible('In the kitchen')]).toEqual([false, true]);
    });

    it('reads another kitchen at once when the device changes to it, and drops the old tickets', async () => {
      const app = await openOwnerApp({
        restaurants: () => of([CAIRO_GRILL, DOKKI]),
        orders: ({ restaurantId }) => (restaurantId === 1 ? of([order(41)]) : NEVER),
      });
      await app.goTo('/orders');
      await app.press('Cairo Grill');
      expect(numbers(app, 'New')).toEqual(['Order 41']);

      await app.press('Your account');
      app.dialog()?.querySelector<HTMLButtonElement>('[aria-pressed="false"]')?.click();
      await app.settle();

      expect(app.restaurantsApi.getActiveOrders).toHaveBeenLastCalledWith({ restaurantId: 2 });
      expect(app.root.querySelectorAll('article')).toHaveLength(0);
    });
  });

  describe('steps', () => {
    const steps = [
      ['Accept', 'AwaitingRestaurant', 'Accepted', 'acceptOrder'],
      ['Start cooking', 'Accepted', 'Preparing', 'startPreparingOrder'],
      ['Food is ready', 'Preparing', 'ReadyForPickup', 'markOrderReady'],
    ] as const;

    it.each(steps)('sends "%s" once on a double tap, and moves the ticket only when the server confirms', async (name, before, after, call) => {
      const answer = new Subject<unknown>();
      const app = await openBoard({
        orders: reads([order(41, { fulfillmentStatus: before })], [order(41, { fulfillmentStatus: after })]),
        accept: () => answer,
        startCooking: () => answer,
        ready: () => answer,
      });
      const shown = board(app);

      const button = buttonOf(app, 41, name);
      button.click();
      button.click();
      await app.settle();

      expect(app.ordersApi[call]).toHaveBeenCalledExactlyOnceWith({ orderId: 41 });
      expect(buttonOf(app, 41, name).disabled).toBe(true);
      expect(buttonOf(app, 41, name).getAttribute('aria-busy')).toBe('true');
      expect(board(app)).toEqual(shown);

      answer.next({});
      answer.complete();
      await app.settle();

      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledTimes(2);
      expect(ringOf(app, 41)).toBe({ Accepted: 'Accepted', Preparing: 'Cooking', ReadyForPickup: 'Ready' }[after]);
      expect(document.activeElement?.textContent.trim()).toBe('Order 41');
    });

    it('says "It’s ready now" behind the dots of an accepted order only', async () => {
      const app = await openBoard({
        orders: reads(
          [order(40, { fulfillmentStatus: 'Accepted' }), order(35, { fulfillmentStatus: 'Preparing' })],
          [order(40, { fulfillmentStatus: 'ReadyForPickup' }), order(35, { fulfillmentStatus: 'Preparing' })],
        ),
      });
      expect(ticket(app, 35).querySelector('[aria-haspopup="menu"]')).toBeNull();

      await tap(app, 40, 'More for order 40');
      const item = document.querySelector<HTMLElement>('[role="menuitem"]');
      expect(item?.textContent).toContain('It’s ready now');
      expect(item?.textContent).toContain('Nothing to cook');
      item?.click();
      item?.click();
      await app.settle();

      expect(app.ordersApi.markOrderReady).toHaveBeenCalledExactlyOnceWith({ orderId: 40 });
      expect(app.ordersApi.startPreparingOrder).not.toHaveBeenCalled();
      expect(board(app).counter).toEqual(['Order 40']);
    });

    it('leaves the ticket after a network failure, says so and repeats nothing', async () => {
      const app = await openBoard({ orders: () => of([order(41)]), accept: offline });

      await tap(app, 41, 'Accept');

      expect(board(app).new).toEqual(['Order 41']);
      expect(ticket(app, 41).querySelector('[role="alert"]')?.textContent).toContain('That didn’t go through');
      expect(app.root.textContent).not.toContain('Raw title');
      expect(buttonOf(app, 41, 'Accept').disabled).toBe(false);

      await wait(app, 60_000);
      expect(app.ordersApi.acceptOrder).toHaveBeenCalledOnce();
    });

    it('forgets the failure when the board shows that the step did reach the server', async () => {
      const app = await openBoard({
        orders: reads([order(41)], [order(41)], [order(41, { fulfillmentStatus: 'Accepted' })]),
        accept: offline,
      });
      await tap(app, 41, 'Accept');

      await wait(app, 10_000);

      expect(board(app).kitchen).toEqual(['Order 41']);
      expect(ticket(app, 41).querySelector('[role="alert"]')).toBeNull();
    });

    it('keeps every step running until the board shows its result, also when another step reads the board again', async () => {
      const slow = new Subject<OwnerActiveOrderResponse[]>();
      const app = await openBoard({ orders: reads([order(41), order(42)], () => slow) });

      await tap(app, 41, 'Accept');
      await tap(app, 42, 'Accept');
      expect(buttonOf(app, 41, 'Accept').disabled).toBe(true);
      expect(buttonOf(app, 42, 'Accept').disabled).toBe(true);

      slow.next([order(41, { fulfillmentStatus: 'Accepted' }), order(42, { fulfillmentStatus: 'Accepted' })]);
      slow.complete();
      await app.settle();
      expect(buttonOf(app, 41, 'Start cooking').disabled).toBe(false);
      expect(buttonOf(app, 42, 'Start cooking').disabled).toBe(false);
    });

    it('gives up on a step that never gets an answer, and says so', async () => {
      const app = await openBoard({ orders: () => of([order(41)]), accept: () => NEVER });

      await tap(app, 41, 'Accept');
      await wait(app, 20_000);

      expect(ticket(app, 41).querySelector('[role="alert"]')?.textContent).toContain('That didn’t go through');
      expect(buttonOf(app, 41, 'Accept').disabled).toBe(false);
    });

    it('finishes a step after the person has left the page', async () => {
      const answer = new Subject<unknown>();
      const app = await openBoard({ orders: () => of([order(41)]), accept: () => answer });
      await tap(app, 41, 'Accept');
      await app.goTo('/menu');

      answer.next({});
      answer.complete();
      await app.settle();

      expect(app.heading()).toBe('Menu');
      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledTimes(2);
    });

    it('does not let an older read of the board undo a step', async () => {
      const slow = new Subject<OwnerActiveOrderResponse[]>();
      const app = await openBoard({
        orders: reads([order(41)], () => slow, [order(41, { fulfillmentStatus: 'Accepted' })]),
      });
      // Not `wait`: with a request in flight nothing has to settle first.
      await vi.advanceTimersByTimeAsync(10_000);

      await tap(app, 41, 'Accept');
      slow.next([order(41)]);
      await app.settle();

      expect(board(app).kitchen).toEqual(['Order 41']);
    });
  });

  describe('time to answer', () => {
    it('counts down to the acceptance deadline, and says when it is urgent', async () => {
      const app = await openBoard({ orders: () => of([order(42, { acceptanceDeadline: inSeconds(182) })]) });
      expect(ticket(app, 42).textContent).toContain('Time to answer');
      expect(ticket(app, 42).textContent).toContain('3:02');

      await wait(app, 2_000);

      expect(ticket(app, 42).textContent).toContain('Answer now');
      expect(ticket(app, 42).textContent).toContain('3:00');
    });

    it('turns late and red past the deadline, and can still be accepted', async () => {
      const app = await openBoard({ orders: () => of([order(37, { acceptanceDeadline: inSeconds(-179) })]) });
      expect(ticket(app, 37).textContent).toContain('Late by 2 minutes');

      await wait(app, 1_000);

      expect(ticket(app, 37).textContent).toContain('Late by 3 minutes');
      expect(ticket(app, 37).textContent).toContain('You can still accept it');
      expect(ticket(app, 37).querySelector('[data-segment="stuck"]')).not.toBeNull();
      expect(ticket(app, 37).querySelector('[data-centre="problem"]')).not.toBeNull();

      await tap(app, 37, 'Accept');
      expect(app.ordersApi.acceptOrder).toHaveBeenCalledExactlyOnceWith({ orderId: 37 });
    });
  });

  describe('the filled button of the kitchen', () => {
    const filled = (app: App): string[] =>
      Array.from(column(app, 'In the kitchen').querySelectorAll('article'))
        .filter((article) => article.querySelector('.tal-button--primary'))
        .map((article) => article.querySelector('h3')?.textContent.trim() ?? '');

    it('marks the first ticket whose agent is at the counter', async () => {
      const app = await openBoard({
        orders: () =>
          of([
            order(35, { fulfillmentStatus: 'Preparing' }),
            order(36, { fulfillmentStatus: 'Accepted', deliveryStatus: 'ArrivedAtRestaurant', deliveryAgentFirstName: 'Omar' }),
            order(37, { fulfillmentStatus: 'Preparing', deliveryStatus: 'ArrivedAtRestaurant', deliveryAgentFirstName: 'Adel' }),
          ]),
      });

      expect(filled(app)).toEqual(['Order 36']);
    });

    it('is the oldest one cooking when no agent is there, and none when nothing cooks', async () => {
      const app = await openBoard({
        orders: reads(
          [order(35, { fulfillmentStatus: 'Accepted' }), order(36, { fulfillmentStatus: 'Preparing' }), order(37, { fulfillmentStatus: 'Preparing' })],
          [order(35, { fulfillmentStatus: 'Accepted' })],
        ),
      });
      expect(filled(app)).toEqual(['Order 36']);

      await wait(app, 10_000);
      expect(filled(app)).toEqual([]);
    });
  });

  describe('when someone was faster', () => {
    const now41 = (changes: Partial<OwnerOrderResponse>): OwnerOrderResponse => ({
      ...order(41),
      cancelledBy: null,
      reasonCode: null,
      reasonNote: null,
      ...changes,
    });

    const LEFT = 'so nothing was accepted. It has left the board.';
    it.each([
      ['a customer who cancelled', { fulfillmentStatus: 'Cancelled', cancelledBy: 'Customer' }, 'Salma cancelled 41', LEFT],
      ['the control room', { fulfillmentStatus: 'Cancelled', cancelledBy: 'Admin' }, 'The control room cancelled 41', LEFT],
      ['another device that rejected', { fulfillmentStatus: 'Rejected' }, '41 was already rejected', LEFT],
      ['another device that accepted', { fulfillmentStatus: 'Accepted' }, '41 was already accepted', 'so your tap changed nothing.'],
    ] as const)('explains %s and refreshes the board', async (_name, changes, heading, detail) => {
      const app = await openBoard({
        orders: reads([order(41), order(42)], [order(42)]),
        accept: conflict,
        order: () => of(now41(changes)),
      });

      await tap(app, 41, 'Accept');

      expect(app.ordersApi.getOwnedOrder).toHaveBeenCalledExactlyOnceWith({ orderId: 41 });
      expect(app.dialog()?.querySelector('h2')?.textContent.trim()).toBe(heading);
      expect(app.dialog()?.textContent).toContain(`It happened just before you tapped, ${detail}`);
      expect(board(app).new).toEqual(['Order 42']);

      await app.press('OK');
      expect(app.dialog()).toBeNull();
    });

    it('asks to try again when the order did not move', async () => {
      const app = await openBoard({
        orders: () => of([order(41)]),
        accept: () => throwError(() => failure('ConcurrencyConflict')),
        order: () => of(now41({})),
      });

      await tap(app, 41, 'Accept');

      expect(app.dialog()).toBeNull();
      expect(ticket(app, 41).querySelector('[role="alert"]')?.textContent).toContain('That didn’t go through');
    });
  });

  describe('reading the board', () => {
    it('reads the orders every 10 seconds, also in a hidden tab, and from every page', async () => {
      const app = await openBoard({ orders: reads([order(41)], [order(41), order(42)]) });

      setVisibility('hidden');
      await wait(app, 9_999);
      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledTimes(1);
      await wait(app, 1);
      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledTimes(2);
      expect(board(app).new).toEqual(['Order 41', 'Order 42']);

      await app.goTo('/menu');
      await wait(app, 10_000);
      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledTimes(3);
    });

    it('stops when the session ends', async () => {
      const app = await openBoard();
      app.user.set(null);
      await app.settle();

      await wait(app, 120_000);

      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledOnce();
      expect(app.restaurantsApi.getMyRestaurant).not.toHaveBeenCalled();
    });

    it('reads the state of the kitchen every minute', async () => {
      const app = await openBoard({ restaurant: () => of(detailsOf({ ...CAIRO_GRILL, isPaused: true, isOpen: false })) });
      expect(app.root.querySelector('header')?.textContent).toContain('Open till 1:00 AM');

      await wait(app, 60_000);

      expect(app.restaurantsApi.getMyRestaurant).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1 });
      expect(app.root.querySelector('header')?.textContent).toContain('Paused');
    });

    it('keeps the screen on while the board is visible, and only then', async () => {
      const release = vi.fn().mockResolvedValue(undefined);
      const request = vi.fn().mockResolvedValue({ release });
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
      const app = await openBoard();
      expect(request).toHaveBeenCalledExactlyOnceWith('screen');

      // The browser drops the lock of a hidden tab by itself, so it has to be asked again.
      setVisibility('hidden');
      setVisibility('visible');
      await app.settle();
      expect(request).toHaveBeenCalledTimes(2);

      release.mockClear();
      await app.goTo('/menu');
      expect(release).toHaveBeenCalledOnce();
      setVisibility('visible');
      expect(request).toHaveBeenCalledTimes(2);
    });

    it('works when the browser refuses to keep the screen on', async () => {
      const request = vi.fn().mockRejectedValue(new DOMException('denied', 'NotAllowedError'));
      Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

      const app = await openBoard({ orders: () => of([order(41)]) });

      expect(board(app).new).toEqual(['Order 41']);
    });
  });

  describe('a lost connection', () => {
    it('keeps the last board with its time and its buttons off, and recovers by itself', async () => {
      const app = await openBoard({
        orders: reads([order(41), order(40, { fulfillmentStatus: 'Accepted' })], offline, offline, [order(41)]),
      });
      expect(strips(app)).not.toContain('Not up to date');

      await wait(app, 10_000);
      expect(strips(app)).toContain('Not up to date since 8:32');
      expect(strips(app)).toContain('Trying again by itself');
      expect(board(app).new).toEqual(['Order 41']);
      expect(buttonOf(app, 41, 'Accept').disabled).toBe(true);
      expect(buttonOf(app, 40, 'Start cooking').disabled).toBe(true);
      expect(buttonOf(app, 40, 'More for order 40').disabled).toBe(true);

      // The wait doubles: 20 seconds, then 40.
      await wait(app, 20_000);
      expect(app.restaurantsApi.getActiveOrders).toHaveBeenCalledTimes(3);
      await wait(app, 40_000);
      expect(strips(app)).not.toContain('Not up to date');
      expect(strips(app)).toContain('Up to date again');
      expect(buttonOf(app, 41, 'Accept').disabled).toBe(false);

      await wait(app, 5_000);
      expect(strips(app).trim()).toBe('');
    });

    it('turns the button of a paused board off too', async () => {
      const app = await openBoard({
        restaurants: () => of([{ ...CAIRO_GRILL, isPaused: true, isOpen: false }]),
        orders: reads([], offline),
      });
      expect(app.findButton('Start taking orders')?.disabled).toBe(false);

      await wait(app, 10_000);

      expect(app.findButton('Start taking orders')?.disabled).toBe(true);
    });

    it('says so on the other pages too', async () => {
      const app = await openBoard({ orders: reads([], offline) }, '/menu');

      await wait(app, 10_000);

      expect(strips(app)).toContain('Not up to date since 8:32');
    });

    it('notices a server that never answers', async () => {
      const app = await openBoard({ orders: reads([order(41)], () => NEVER) });

      await wait(app, 10_000 + 20_000);

      expect(strips(app)).toContain('Not up to date since 8:32');
    });
  });

  describe('without tickets', () => {
    const paused: OwnedRestaurantResponse = { ...CAIRO_GRILL, isPaused: true, isOpen: false };

    it('shows grey tickets while the first board loads', async () => {
      const app = await openBoard({ orders: () => NEVER });

      expect(app.root.querySelector('main [role="status"]')?.textContent).toContain('Loading the orders');
      expect(app.root.querySelectorAll('article')).toHaveLength(0);
    });

    it('says that all is quiet', async () => {
      const app = await openBoard();

      expect(mainText(app)).toContain('All quiet');
      expect(mainText(app)).toContain('You’re open till 1:00 AM. New orders ring here.');
    });

    it('says that the kitchen is closed', async () => {
      const app = await openBoard({ restaurants: () => of([{ ...CAIRO_GRILL, isOpen: false }]) });

      expect(mainText(app)).toContain('Opens at 12:00 PM');
      expect(mainText(app)).toContain('No new orders come in.');
    });

    it('says that the kitchen is paused, and starts taking orders again', async () => {
      const app = await openBoard({ restaurants: () => of([paused]) });
      expect(mainText(app)).toContain('You’re paused');
      expect(mainText(app)).toContain('Customers see you as closed.');

      await app.press('Start taking orders');

      expect(app.restaurantsApi.resumeRestaurant).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1 });
      expect(app.restaurantsApi.getMyRestaurant).toHaveBeenCalledOnce();
      expect(mainText(app)).toContain('All quiet');
    });

    it('stays paused when starting again fails, and says so', async () => {
      const app = await openBoard({ restaurants: () => of([paused]), restaurant: () => of(detailsOf(paused)), resume: offline });

      await app.press('Start taking orders');

      expect(mainText(app)).toContain('You’re paused');
      expect(app.root.querySelector('main [role="alert"]')?.textContent).toContain('That didn’t go through');
    });

    it('still shows the orders of a kitchen that is paused or closed', async () => {
      const app = await openBoard({
        restaurants: () => of([paused]),
        orders: () => of([order(35, { fulfillmentStatus: 'Preparing' })]),
      });

      expect(board(app).kitchen).toEqual(['Order 35']);
      expect(mainText(app)).not.toContain('You’re paused');
    });

    it('explains a first read that failed, and recovers with Try again', async () => {
      const app = await openBoard({ orders: reads(offline, [order(41)]) });
      const alert = app.root.querySelector('main [role="alert"]')?.textContent;
      expect(alert).toContain('We couldn’t load your orders');
      expect(alert).not.toContain('Raw title');

      await app.press('Try again');

      expect(board(app).new).toEqual(['Order 41']);
    });

    it('recovers from a first read that failed by itself', async () => {
      const app = await openBoard({ orders: reads(offline, [order(41)]) });

      await wait(app, 20_000);

      expect(board(app).new).toEqual(['Order 41']);
    });
  });
});
