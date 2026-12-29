import { TestBed } from '@angular/core/testing';
import { NEVER, of } from 'rxjs';

import { NOW, inSeconds, offline, order, reads } from '../testing/kitchen-orders';
import { CAIRO_GRILL, DOKKI, openOwnerApp } from '../testing/open-owner-app';

/** The order bar and every sound (specs/009 D19, D20, D30, D31; boards 30, 31, 38, 39 and 46; test catalogue 26 to 30). */
describe('Order bar and sound', () => {
  type Setup = Parameters<typeof openOwnerApp>[0];
  type App = Awaited<ReturnType<typeof openOwnerApp>>;

  // The first load of a page takes real time, and `settle()` would move the faked clock through it.
  beforeAll(async () => {
    await Promise.all([
      import('./features/orders/orders.page'),
      import('./features/menu/menu.page'),
      import('./features/history/history.page'),
      import('./features/hours/hours.page'),
    ]);
  });
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], now: NOW });
  });
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  async function open(setup: Partial<Setup> = {}, url = '/orders'): Promise<App> {
    const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), ...setup });
    await app.goTo(url);
    return app;
  }
  async function wait(app: App, seconds: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    await app.settle();
  }

  const bar = (app: App) => app.root.querySelector<HTMLElement>('[role="region"][aria-label="Waiting orders"]');
  const barWords = (app: App): string => bar(app)?.textContent.replace(/\s+/g, ' ') ?? '';
  const strips = (app: App): string => app.root.querySelector('tal-strips')?.textContent ?? '';
  const hoda = (deadline: number) => order(43, { customerFirstName: 'Hoda', acceptanceDeadline: inSeconds(deadline) });

  describe('the bar', () => {
    it.each(['/orders', '/menu', '/history', '/hours'])('is on %s while an order waits, and only then', async (url) => {
      const app = await open({ orders: reads([hoda(592)], [order(43, { fulfillmentStatus: 'Accepted' })]) }, url);
      expect(barWords(app)).toContain('1 new order');
      expect(barWords(app)).toContain('43, Hoda');
      expect(barWords(app)).toContain('9:52');

      await wait(app, 10);

      expect(bar(app)).toBeNull();
    });

    it('counts the orders and names the oldest', async () => {
      const app = await open({ orders: () => of([order(41), order(42), order(40, { fulfillmentStatus: 'Preparing' })]) });

      expect(barWords(app)).toContain('2 orders are waiting for your answer');
      expect(barWords(app)).toContain('Oldest: 41, Salma');
      expect(app.findButton('Show 41')).toBeDefined();
    });

    it('turns red for the last three minutes, and says when the order is late', async () => {
      const app = await open({ orders: () => of([order(41, { acceptanceDeadline: inSeconds(181) })]) });
      expect(bar(app)?.dataset['urgent']).toBe('false');

      await wait(app, 1);
      expect(bar(app)?.dataset['urgent']).toBe('true');
      expect(barWords(app)).toContain('Order 41 needs an answer');
      expect(barWords(app)).toContain('3:00');

      await wait(app, 180 + 120);
      expect(barWords(app)).toContain('Order 41 is late by 2 minutes');
    });

    it('says how many more wait behind a late order', async () => {
      const app = await open({ orders: () => of([order(37, { customerFirstName: 'Hany', acceptanceDeadline: inSeconds(-180) }), order(41), order(42)]) });

      expect(barWords(app)).toContain('Order 37 is late by 3 minutes');
      expect(barWords(app)).toContain('Hany, and 2 more are waiting');
    });

    it('announces an order without the seconds, which would be read all the time', async () => {
      const app = await open({ orders: reads([], [hoda(592)]) });
      const spoken = app.root.querySelector('tal-order-bar [role="status"]');
      expect(spoken?.textContent.trim()).toBe('');

      await wait(app, 10);

      expect(spoken?.textContent).toContain('1 new order');
      expect(spoken?.textContent).not.toMatch(/\d:\d\d/);
    });

    it('keeps its room on the board, so nothing moves when an order arrives', async () => {
      const app = await open({ orders: () => of([order(40, { fulfillmentStatus: 'Preparing' })]) });

      expect(bar(app)).toBeNull();
      expect(app.root.querySelector('tal-order-bar')?.classList).toContain('tal-owner-bar--reserved');
      await app.goTo('/menu');
      expect(app.root.querySelector('tal-order-bar')?.classList).not.toContain('tal-owner-bar--reserved');
    });

    it('shows the oldest ticket from another page', async () => {
      const app = await open({ orders: () => of([order(41), order(42)]) }, '/menu');

      await app.press('Show 41');

      expect(app.router.url).toBe('/orders');
      expect(document.activeElement?.id).toBe('order-41');
    });

    it('shows New at the ticket when the board shows another column, also a second time', async () => {
      const app = await open({ orders: () => of([order(41), order(35, { fulfillmentStatus: 'Preparing' })]) });

      for (let time = 0; time < 2; time++) {
        await app.press('Kitchen');
        await app.press('Show 41');
        expect(app.root.querySelector('main button[aria-pressed="true"]')?.textContent).toContain('New');
        expect(document.activeElement?.id).toBe('order-41');
      }
    });
  });

  /** Board 46: "Show" puts a line around the ticket for two seconds. */
  describe('the line around the ticket', () => {
    const pointedAt = (app: App): string[] =>
      Array.from(app.root.querySelectorAll('article[data-pointed="true"] h3')).map((heading) => heading.id);
    const isRed = (app: App, id: number): boolean =>
      app.root.querySelector(`#order-${id}`)?.closest('article')?.dataset['urgent'] === 'true';
    const twoOrders = () => of([order(41), order(42)]);

    it('stands around the order of the bar only, for two seconds', async () => {
      const app = await open({ orders: twoOrders });
      expect(pointedAt(app)).toEqual([]);

      await app.press('Show 41');
      expect(pointedAt(app)).toEqual(['order-41']);
      await wait(app, 1.9);
      expect(pointedAt(app)).toEqual(['order-41']);
      await wait(app, 0.2);
      expect(pointedAt(app)).toEqual([]);
    });

    it('starts its two seconds again at a second tap, and comes back after it went away', async () => {
      const app = await open({ orders: twoOrders });

      await app.press('Show 41');
      await wait(app, 1.5);
      await app.press('Show 41');
      await wait(app, 1.5);
      expect(pointedAt(app)).toEqual(['order-41']);
      await wait(app, 0.6);
      expect(pointedAt(app)).toEqual([]);

      await app.press('Show 41');
      expect(pointedAt(app)).toEqual(['order-41']);
    });

    it.each(['/menu', '/history', '/hours'])('is there when the board opens from %s', async (url) => {
      const app = await open({ orders: twoOrders }, url);

      await app.press('Show 41');

      expect(pointedAt(app)).toEqual(['order-41']);
    });

    it('is there when a narrow screen shows another column', async () => {
      const app = await open({ orders: () => of([order(41), order(35, { fulfillmentStatus: 'Preparing' })]) });
      await app.press('Kitchen');

      await app.press('Show 41');

      expect(pointedAt(app)).toEqual(['order-41']);
    });

    it('is red from the last three minutes on, also when late', async () => {
      const app = await open({ orders: () => of([order(41, { acceptanceDeadline: inSeconds(182) }), order(42)]) });
      await app.press('Show 41');
      expect(isRed(app, 41)).toBe(false);

      await wait(app, 3);
      await app.press('Show 41');
      expect(pointedAt(app)).toEqual(['order-41']);
      expect(isRed(app, 41)).toBe(true);
      expect(isRed(app, 42)).toBe(false);

      await wait(app, 200);
      await app.press('Show 41');
      expect(pointedAt(app)).toEqual(['order-41']);
      expect(isRed(app, 41)).toBe(true);
    });

    it('leaves with an answered order, and the next one gets its own two seconds', async () => {
      const answered = order(41, { fulfillmentStatus: 'Accepted' });
      const app = await open({ orders: reads([order(41), order(42)], [answered, order(42)]) });
      await app.press('Show 41');
      await wait(app, 1);
      await app.press('Accept');
      expect(pointedAt(app)).toEqual([]);

      await app.press('Show 42');
      await wait(app, 1.5);
      expect(pointedAt(app)).toEqual(['order-42']);
      await wait(app, 0.6);
      expect(pointedAt(app)).toEqual([]);
    });

    it('leaves no timer behind when the person leaves the board', async () => {
      const app = await open({ orders: twoOrders });
      const clear = vi.spyOn(globalThis, 'clearTimeout');
      const set = vi.spyOn(globalThis, 'setTimeout');
      await app.press('Show 41');
      const line = set.mock.results[set.mock.calls.findIndex(([, time]) => time === 2000)]?.value;
      expect(line).toBeDefined();

      await app.goTo('/menu');
      expect(clear).toHaveBeenCalledWith(line);

      await app.goTo('/orders');
      expect(pointedAt(app)).toEqual([]);
    });
  });

  describe('the bell', () => {
    it('rings at once, every 20 seconds, then every 5, and stops when no order waits', async () => {
      const waiting = [order(41, { acceptanceDeadline: inSeconds(180 + 50) })];
      const app = await open({ orders: reads([], waiting, waiting, waiting, waiting, waiting, waiting, []) }, '/menu');
      expect(app.audio.rings()).toEqual([]);

      await wait(app, 120);

      // It arrives at 10 and is urgent from 50 on. The read at 70 says that nobody waits; a ring is due in that moment too.
      expect(app.audio.rings().filter((at) => at < 70)).toEqual([10, 30, 50, 55, 60, 65]);
      expect(app.audio.rings().filter((at) => at > 70)).toEqual([]);
    });

    it('rings at once for a second order, and every 5 seconds for a late one', async () => {
      const app = await open({ orders: reads([order(41)], [order(41), order(42)]) });
      await wait(app, 31);
      expect(app.audio.rings()).toEqual([0, 10, 30]);

      TestBed.resetTestingModule();
      const late = await open({ orders: () => of([order(37, { acceptanceDeadline: inSeconds(-60) })]) });
      await wait(late, 11);
      expect(late.audio.rings()).toEqual([0, 5, 10]);
    });

    it('keeps ringing when the clock of the device is put back', async () => {
      const app = await open({ orders: () => of([order(41)]) });
      vi.setSystemTime(new Date(NOW.getTime() - 600_000));
      const before = app.audio.rings().length;

      // The next read counts again from its own time, so the bell is late by one interval at most.
      await wait(app, 51);

      expect(app.audio.rings().length).toBeGreaterThanOrEqual(before + 2);
    });

    it('is silent for the orders of a kitchen this device left', async () => {
      const app = await openOwnerApp({
        restaurants: () => of([CAIRO_GRILL, DOKKI]),
        orders: ({ restaurantId }) => (restaurantId === 1 ? of([order(41)]) : NEVER),
      });
      await app.goTo('/orders');
      await app.press('Cairo Grill');
      const before = app.audio.rings().length;
      expect(before).toBe(1);

      await app.press('Your account');
      app.dialog()?.querySelector<HTMLButtonElement>('[aria-pressed="false"]')?.click();
      await app.settle();
      await wait(app, 60);

      expect(app.audio.rings()).toHaveLength(before);
    });

    it('stops when the session ends', async () => {
      const app = await open({ orders: () => of([order(41)]) });
      app.user.set(null);
      await app.settle();
      await wait(app, 60);

      expect(app.audio.rings()).toEqual([0]);
    });
  });

  describe('sound that is off', () => {
    it('says so while the browser blocks it, and the first tap anywhere turns it on', async () => {
      const app = await open({ orders: () => of([order(41)]), soundBlocked: true });
      expect(strips(app)).toContain('Sound is off');
      expect(strips(app)).toContain('You won’t hear new orders');
      expect(app.root.querySelector('header')?.textContent).not.toContain('Sound on');
      await wait(app, 30);
      expect(app.audio.rings()).toEqual([]);

      await app.press('Kitchen');

      expect(strips(app)).not.toContain('Sound is off');
      expect(app.root.querySelector('header')?.textContent).toContain('Sound on');
      // An order is waiting, so it rings at once.
      expect(app.audio.rings()).toHaveLength(1);
    });

    it('is turned on from the strip', async () => {
      const app = await open({ soundBlocked: true }, '/menu');

      await app.press('Turn sound on');

      expect(strips(app).trim()).toBe('');
      expect(document.activeElement?.id).toBe('main-content');
    });

    it('stays off on this device after the owner muted it, until they turn it on', async () => {
      const app = await open({ orders: () => of([order(41)]) });
      const mute = async (opened: App): Promise<void> => {
        await opened.press('Your account');
        await opened.press('Sound for new orders');
        await opened.press('Close');
      };
      expect(app.audio.rings()).toEqual([0]);
      await mute(app);
      await wait(app, 60);
      expect(strips(app)).toContain('Sound is off');
      expect(app.audio.rings()).toEqual([0]);

      TestBed.resetTestingModule();
      const again = await open({ orders: () => of([order(41)]) });
      await wait(again, 30);
      expect(strips(again)).toContain('Sound is off');
      expect(again.audio.rings()).toEqual([]);

      await again.press('Turn sound on');
      expect(strips(again)).not.toContain('Sound is off');
      expect(again.audio.rings()).toHaveLength(1);
      expect(localStorage.getItem('talabat.owner.sound')).toBeNull();
    });

    it('says so in a browser without sound', async () => {
      const app = await open({ orders: () => of([order(41)]), soundMissing: true });

      expect(strips(app)).toContain('Sound is off');
      await app.press('Turn sound on');
      expect(strips(app)).toContain('Sound is off');
    });

    it('comes after a lost connection', async () => {
      const app = await open({ orders: reads([], offline), soundBlocked: true });

      await wait(app, 10);

      expect(strips(app)).toContain('Not up to date');
      expect(strips(app)).not.toContain('Sound is off');
    });
  });

  describe('the tones of the connection', () => {
    it('plays the low one once after a minute, and the high one once when it is back', async () => {
      // The reads: 0, 10 (fails), 30, 70, 130 fail, 190 works.
      const app = await open({ orders: reads([], offline, offline, offline, offline, []) });

      await wait(app, 69);
      expect(app.audio.lowTones()).toEqual([]);
      await wait(app, 100);
      expect(app.audio.lowTones()).toEqual([70]);
      expect(app.audio.highTones()).toEqual([]);

      await wait(app, 60);
      expect(app.audio.lowTones()).toEqual([70]);
      expect(app.audio.highTones()).toEqual([190]);
    });

    it('plays neither when the connection was away for less than a minute', async () => {
      const app = await open({ orders: reads([], offline, []) });

      await wait(app, 120);

      expect([...app.audio.lowTones(), ...app.audio.highTones()]).toEqual([]);
    });

    it('plays neither when the read of the orders is what ends the session', async () => {
      const app = await open({
        orders: reads([], () => {
          app.user.set(null);
          return offline();
        }),
      });

      await wait(app, 200);

      expect([...app.audio.lowTones(), ...app.audio.highTones()]).toEqual([]);
      expect(strips(app)).not.toContain('Not up to date');
    });

    it('plays neither when the owner muted the sound', async () => {
      localStorage.setItem('talabat.owner.sound', 'off');
      const app = await open({ orders: reads([], offline, offline, offline, offline, []) });

      await wait(app, 200);

      expect([...app.audio.lowTones(), ...app.audio.highTones()]).toEqual([]);
    });
  });
});
