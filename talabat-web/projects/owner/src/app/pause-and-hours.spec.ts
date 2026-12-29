import { TestBed } from '@angular/core/testing';
import { OwnedRestaurantDetailsResponse } from '@talabat/api-owner';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import { NOW, failure, offline, order, reads } from '../testing/kitchen-orders';
import { CAIRO_GRILL, DOKKI, detailsOf, openOwnerApp } from '../testing/open-owner-app';

/** Pausing, the opening hours and the description (specs/009 D27, D28, D30; boards 33, 34, 38, 39; tests 36 to 38, 41). */
describe('Pause and hours', () => {
  type Setup = Parameters<typeof openOwnerApp>[0];
  type App = Awaited<ReturnType<typeof openOwnerApp>>;

  const OPEN = detailsOf(CAIRO_GRILL);
  const PAUSED = detailsOf({ ...CAIRO_GRILL, isPaused: true, isOpen: false });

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

  /** A server that remembers what it was told. */
  function kitchen(start: OwnedRestaurantDetailsResponse = OPEN) {
    let now = start;
    const become = (changes: Partial<OwnedRestaurantDetailsResponse>): Observable<OwnedRestaurantDetailsResponse> => {
      now = { ...now, ...changes };
      return of(now);
    };
    return {
      become,
      setup: {
        restaurants: () => of([now]),
        restaurant: () => of(now),
        pause: () => become({ isPaused: true, isOpen: false }),
        resume: () => become({ isPaused: false, isOpen: true }),
        saveHours: ({ updateOpeningHoursRequest: { opensAt, closesAt } }) =>
          become({ openingHours: { opensAt: opensAt ?? '', closesAt: closesAt ?? '' } }),
        saveDescription: ({ updateDescriptionRequest }) => become(updateDescriptionRequest),
      } satisfies Setup,
    };
  }
  async function open(setup: Partial<Setup> = {}, url = '/hours'): Promise<App> {
    const app = await openOwnerApp({ ...kitchen().setup, ...setup });
    await app.goTo(url);
    return app;
  }
  async function wait(app: App, seconds: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    await app.settle();
  }

  const text = (element: Element | null | undefined): string => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const page = (app: App): string => text(app.root.querySelector('main'));
  const strips = (app: App): string => text(app.root.querySelector('tal-strips'));
  const dialog = (app: App): string => text(app.dialog());
  function field(app: App, label: string): HTMLInputElement | HTMLTextAreaElement {
    const input = Array.from(app.root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('main input, main textarea')).find((entry) =>
      text(entry.labels?.[0]).startsWith(label),
    );
    if (!input) throw new Error(`there is no field "${label}"`);
    return input;
  }
  async function write(app: App, values: Record<string, string>): Promise<void> {
    for (const [label, value] of Object.entries(values)) {
      const input = field(app, label);
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    await app.settle();
  }
  const problemOf = (app: App, label: string): string | null => {
    const input = field(app, label);
    return input.getAttribute('aria-invalid') === 'true'
      ? text(document.getElementById(input.getAttribute('aria-describedby') ?? ''))
      : null;
  };

  describe('pausing', () => {
    it('is one tap, and every page then says so until the owner starts again', async () => {
      const app = await open();
      expect(page(app)).toContain('Taking orders');
      expect(page(app)).toContain('Open till 1:00 AM');
      expect(strips(app)).toBe('');

      await app.press('Pause orders');

      expect(app.restaurantsApi.pauseRestaurant).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1 });
      expect(app.dialog()).toBeNull();
      for (const url of ['/orders', '/menu', '/history', '/hours']) {
        await app.goTo(url);
        expect(strips(app), url).toContain('You’re paused');
        expect(text(app.root.querySelector('header')), url).toContain('Paused');
      }

      await app.press('Start taking orders');
      expect(app.restaurantsApi.resumeRestaurant).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1 });
      expect(strips(app)).toBe('');
      expect(page(app)).toContain('Taking orders');
    });

    it('can be done from the board', async () => {
      const app = await open({}, '/orders');

      await app.press('Pause orders');

      expect(app.restaurantsApi.pauseRestaurant).toHaveBeenCalledOnce();
      expect(strips(app)).toContain('You’re paused');
      expect(app.findButton('Pause orders')).toBeUndefined();
    });

    it('waits for the server, and sends one request for a double tap', async () => {
      const answer = new Subject<OwnedRestaurantDetailsResponse>();
      const server = kitchen();
      const app = await open({ ...server.setup, pause: () => answer });

      await app.press('Pause orders');
      await app.press('Pause orders');
      expect(app.restaurantsApi.pauseRestaurant).toHaveBeenCalledOnce();
      expect(strips(app)).toBe('');

      server.become(PAUSED);
      answer.next(PAUSED);
      answer.complete();
      await app.settle();
      expect(strips(app)).toContain('You’re paused');
    });

    it('believes the answer when the read after it fails', async () => {
      const answers = [() => of(OPEN), offline];
      const app = await open({ pause: () => of(PAUSED), restaurant: () => (answers.shift() ?? offline)() });

      await app.press('Pause orders');

      expect(strips(app)).toContain('You’re paused');
    });

    it.each(['/hours', '/orders'])('says on %s that it did not go through, and repeats nothing', async (url) => {
      const app = await open({ pause: offline }, url);

      await app.press('Pause orders');
      await wait(app, 5);

      expect(text(app.root.querySelector('header [role="alert"], main [role="alert"]'))).toContain('That didn’t go through. Try again.');
      expect(app.restaurantsApi.pauseRestaurant).toHaveBeenCalledOnce();
      expect(app.findButton('Pause orders')?.disabled).toBe(false);
    });

    it('says nothing failed when only the answer was lost', async () => {
      const server = kitchen();
      const app = await open({
        ...server.setup,
        pause: () => {
          server.become({ isPaused: true, isOpen: false });
          return offline();
        },
      });

      await app.press('Pause orders');

      expect(strips(app)).toContain('You’re paused');
      expect(app.root.querySelector('main [role="alert"]')).toBeNull();
    });

    it('says in the strip that starting again did not go through', async () => {
      const app = await open({ ...kitchen(PAUSED).setup, resume: offline }, '/menu');

      await app.press('Start taking orders');

      expect(strips(app)).toContain('You’re paused');
      expect(strips(app)).toContain('That didn’t go through. Try again.');
    });

    it('forgets a lost answer once the server has shown that the pause worked', async () => {
      const server = kitchen();
      const app = await open(
        {
          ...server.setup,
          pause: () => {
            server.become({ isPaused: true, isOpen: false });
            return offline();
          },
        },
        '/orders',
      );
      await app.press('Pause orders');

      // The owner starts again from another device.
      server.become({ isPaused: false, isOpen: true });
      await wait(app, 61);

      expect(app.findButton('Pause orders')).toBeDefined();
      expect(app.root.querySelector('header [role="alert"]')).toBeNull();
    });

    it('pauses the other kitchen while the first one still waits for its answer', async () => {
      const app = await open({
        restaurants: () => of([CAIRO_GRILL, { ...DOKKI, isPaused: false }]),
        restaurant: ({ restaurantId }) => of(restaurantId === 1 ? OPEN : { ...detailsOf(DOKKI), isPaused: false }),
        pause: () => NEVER,
      });
      await app.press('Cairo Grill');
      await app.press('Pause orders');
      await app.press('Your account');
      await app.press('Cairo Grill, Dokki');
      await app.press('Close');

      await app.press('Pause orders');

      expect(app.restaurantsApi.pauseRestaurant).toHaveBeenLastCalledWith({ restaurantId: 2 });
    });

    it('is still possible while the opening hours keep the kitchen closed', async () => {
      const app = await open(kitchen({ ...OPEN, isOpen: false }).setup);

      expect(page(app)).toContain('Opens at 12:00 PM');
      expect(page(app)).not.toContain('Taking orders');
      expect(app.findButton('Pause orders')).toBeDefined();
    });

    it('is not offered for a kitchen that is not on the market', async () => {
      const app = await open(kitchen({ ...PAUSED, isListed: false }).setup);

      expect(page(app)).toContain('Not on the market yet');
      expect(strips(app)).toBe('');
      expect(app.findButton('Pause orders')).toBeUndefined();
    });
  });

  describe('the strips', () => {
    it('show one at a time: a lost connection, then paused, then sound', async () => {
      const app = await open({ ...kitchen(PAUSED).setup, orders: reads([], offline, []), soundBlocked: true });
      expect(strips(app)).toContain('You’re paused');
      expect(strips(app)).not.toContain('Sound is off');

      await wait(app, 10);
      expect(strips(app)).toContain('Not up to date');
      expect(strips(app)).not.toContain('You’re paused');

      await wait(app, 25);
      expect(strips(app)).toContain('You’re paused');
      expect(strips(app)).not.toContain('Not up to date');
    });

    it('leave the sound for last', async () => {
      const app = await open({ ...kitchen(PAUSED).setup, soundMissing: true });
      expect(strips(app)).not.toContain('Sound is off');

      await app.press('Start taking orders');

      expect(strips(app)).toContain('Sound is off');
    });
  });

  describe('the hours', () => {
    it('shows the hours of the server, and that they end after midnight', async () => {
      const app = await open();

      expect(field(app, 'Opens').value).toBe('12:00');
      expect(field(app, 'Closes').value).toBe('01:00');
      expect(page(app)).toContain('Closes the next day, after midnight.');

      await write(app, { Closes: '23:00' });
      expect(page(app)).not.toContain('Closes the next day');
      await write(app, { Closes: '00:00' });
      expect(page(app)).toContain('Closes at midnight.');
    });

    it('saves them, and says what the server made of them', async () => {
      const app = await open();

      await write(app, { Closes: '02:30' });
      await app.press('Save hours');

      expect(app.restaurantsApi.updateOpeningHours).toHaveBeenCalledExactlyOnceWith({
        restaurantId: 1,
        updateOpeningHoursRequest: { opensAt: '12:00:00', closesAt: '02:30:00' },
      });
      expect(page(app)).toContain('Saved. You’re open till 2:30 AM');
      expect(page(app)).toContain('Open till 2:30 AM');
      expect(app.dialog()).toBeNull();
    });

    it('says plainly when the new hours closed the kitchen, and offers to change them', async () => {
      const server = kitchen();
      const app = await open({
        ...server.setup,
        saveHours: () => server.become({ isOpen: false, openingHours: { opensAt: '10:00:00', closesAt: '20:00:00' } }),
      });

      await write(app, { Opens: '10:00', Closes: '20:00' });
      await app.press('Save hours');

      expect(dialog(app)).toContain('Saved. You’re closed now');
      expect(dialog(app)).toContain('Opens at 10:00 AM');
      expect(dialog(app)).toContain('It’s 8:32 PM and your new hours are 10:00 AM to 8:00 PM.');
      expect(dialog(app)).toContain('Orders already on the board carry on.');

      await app.press('Change hours');
      expect(app.dialog()).toBeNull();
      expect(document.activeElement).toBe(field(app, 'Opens'));
    });

    it('does not blame the hours for a pause', async () => {
      const app = await open(kitchen(PAUSED).setup);

      await write(app, { Closes: '02:00' });
      await app.press('Save hours');

      expect(app.dialog()).toBeNull();
      expect(page(app)).toContain('Saved.');
      expect(page(app)).not.toContain('You’re open');
    });

    it('says that they are saved when only the answer was lost', async () => {
      const server = kitchen();
      const app = await open({
        ...server.setup,
        saveHours: () => {
          server.become({ isOpen: false, openingHours: { opensAt: '12:00:00', closesAt: '20:00:00' } });
          return offline();
        },
      });

      await write(app, { Closes: '20:00' });
      await app.press('Save hours');

      expect(dialog(app)).toContain('Saved. You’re closed now');
      expect(page(app)).not.toContain('That didn’t go through');
    });

    it('does not go on saying that the kitchen is open after a pause', async () => {
      const app = await open();
      await write(app, { Closes: '02:30' });
      await app.press('Save hours');

      await app.press('Pause orders');

      expect(page(app)).not.toContain('You’re open');
    });

    it('lets the server refuse equal times, and says so at the field', async () => {
      const app = await open({ saveHours: () => throwError(() => failure('InvalidOpeningHours')) });

      await write(app, { Closes: '12:00' });
      await app.press('Save hours');

      expect(app.restaurantsApi.updateOpeningHours).toHaveBeenCalledOnce();
      expect(problemOf(app, 'Closes')).toBe('It can’t close at the time it opens.');
      expect(field(app, 'Closes').value).toBe('12:00');

      await write(app, { Closes: '13:00' });
      expect(problemOf(app, 'Closes')).toBeNull();
    });

    it('asks for a time that is missing, and sends nothing', async () => {
      const app = await open();

      await write(app, { Opens: '' });
      await app.press('Save hours');

      expect(problemOf(app, 'Opens')).toBe('Choose a time.');
      expect(app.restaurantsApi.updateOpeningHours).not.toHaveBeenCalled();
    });

    it('keeps the times after a failure, and repeats nothing', async () => {
      const app = await open({ saveHours: offline });

      await write(app, { Closes: '03:00' });
      await app.press('Save hours');
      await wait(app, 70);

      expect(field(app, 'Closes').value).toBe('03:00');
      expect(page(app)).toContain('That didn’t go through. Try again.');
      expect(app.restaurantsApi.updateOpeningHours).toHaveBeenCalledOnce();
    });

    it('keeps the end of the day as the server wrote it when only the opening changes', async () => {
      const app = await open(kitchen({ ...OPEN, openingHours: { opensAt: '10:00:00', closesAt: '23:59:59.9999999' } }).setup);

      expect(field(app, 'Closes').value).toBe('23:59');
      await write(app, { Opens: '11:00' });
      await app.press('Save hours');

      expect(app.restaurantsApi.updateOpeningHours).toHaveBeenCalledExactlyOnceWith({
        restaurantId: 1,
        updateOpeningHoursRequest: { opensAt: '11:00:00', closesAt: '23:59:59.9999999' },
      });
    });

    it('follows a change from another device, but never over what the person typed', async () => {
      const server = kitchen();
      const app = await open(server.setup);

      server.become({ openingHours: { opensAt: '09:00:00', closesAt: '01:00:00' } });
      await wait(app, 61);
      expect(field(app, 'Opens').value).toBe('09:00');

      await write(app, { Opens: '08:00' });
      server.become({ openingHours: { opensAt: '07:00:00', closesAt: '01:00:00' } });
      await wait(app, 61);
      expect(field(app, 'Opens').value).toBe('08:00');
    });

    it('still says that they were not saved to a person who left before the answer', async () => {
      const answer = new Subject<OwnedRestaurantDetailsResponse>();
      const app = await open({ saveHours: () => answer });
      await write(app, { Closes: '03:00' });
      await app.press('Save hours');
      await app.goTo('/menu');

      answer.error(failure('Unknown', true));
      await app.settle();
      await app.goTo('/hours');
      expect(page(app)).toContain('Your new hours weren’t saved.');

      await app.goTo('/menu');
      await app.goTo('/hours');
      expect(page(app)).not.toContain('weren’t saved');
    });
  });

  it('takes back what was not saved once it is saved', async () => {
    const first = new Subject<OwnedRestaurantDetailsResponse>();
    const server = kitchen();
    const answers = [() => first, server.setup.saveHours];
    const app = await open({ ...server.setup, saveHours: (request) => (answers.shift() ?? server.setup.saveHours)(request) });
    await write(app, { Closes: '03:00' });
    await app.press('Save hours');
    await app.goTo('/menu');
    first.error(failure('Unknown', true));
    await app.settle();
    await app.goTo('/hours');
    expect(page(app)).toContain('Your new hours weren’t saved.');

    await write(app, { Closes: '03:00' });
    await app.press('Save hours');

    expect(page(app)).toContain('Saved.');
    expect(page(app)).not.toContain('weren’t saved');
  });

  it('tells everything that was not saved, and only to its own kitchen', async () => {
    const hours = new Subject<OwnedRestaurantDetailsResponse>();
    const words = new Subject<OwnedRestaurantDetailsResponse>();
    const app = await open({ saveHours: () => hours, saveDescription: () => words });
    await write(app, { Closes: '03:00' });
    await app.press('Save hours');
    await app.press('Edit');
    await write(app, { 'About the kitchen': 'New words' });
    await app.press('Save text');
    await app.goTo('/menu');
    hours.error(failure('Unknown', true));
    words.error(failure('Unknown', true));
    await app.settle();

    await app.goTo('/hours');

    expect(page(app)).toContain('Your new hours weren’t saved.');
    expect(page(app)).toContain('The text about your kitchen wasn’t saved.');
  });

  describe('about the kitchen', () => {
    it('changes the description, and only that', async () => {
      const app = await open();
      expect(page(app)).toContain('Charcoal grill in Zamalek since 1987.');
      expect(page(app)).toContain('1 Test Street, Cairo');
      expect(page(app)).toContain('Only the control room can change it.');

      await app.press('Edit');
      expect(app.root.querySelectorAll('main textarea')).toHaveLength(1);
      expect(app.root.querySelectorAll('main input')).toHaveLength(2);
      await write(app, { 'About the kitchen': '  Charcoal grill, now in Dokki too.  ' });
      await app.press('Save text');

      expect(app.restaurantsApi.updateDescription).toHaveBeenCalledExactlyOnceWith({
        restaurantId: 1,
        updateDescriptionRequest: { description: 'Charcoal grill, now in Dokki too.' },
      });
      expect(page(app)).toContain('Charcoal grill, now in Dokki too.');
      expect(app.root.querySelector('main textarea')).toBeNull();
      expect(document.activeElement).toBe(app.findButton('Edit'));
    });

    it('can be left as it was', async () => {
      const app = await open();
      await app.press('Edit');
      await write(app, { 'About the kitchen': 'Something else' });

      await app.press('Cancel');

      expect(page(app)).toContain('Charcoal grill in Zamalek since 1987.');
      expect(app.restaurantsApi.updateDescription).not.toHaveBeenCalled();
    });

    it('must not be empty', async () => {
      const app = await open();
      await app.press('Edit');
      await write(app, { 'About the kitchen': '   ' });

      await app.press('Save text');

      expect(problemOf(app, 'About the kitchen')).toBe('Write something about the kitchen.');
      expect(app.restaurantsApi.updateDescription).not.toHaveBeenCalled();
    });

    it('leaves the keyboard focus where the person has moved it', async () => {
      const answer = new Subject<OwnedRestaurantDetailsResponse>();
      const app = await open({ saveDescription: () => answer });
      await app.press('Edit');
      await write(app, { 'About the kitchen': 'New words' });
      await app.press('Save text');
      field(app, 'Opens').focus();

      answer.next({ ...OPEN, description: 'New words' });
      await app.settle();

      expect(document.activeElement).toBe(field(app, 'Opens'));
    });

    it('keeps the words after a failure', async () => {
      const app = await open({ saveDescription: offline });
      await app.press('Edit');
      await write(app, { 'About the kitchen': 'New words' });

      await app.press('Save text');

      expect(field(app, 'About the kitchen').value).toBe('New words');
      expect(text(app.root.querySelector('main [role="alert"]'))).toContain('That didn’t go through. Try again.');
    });
  });

  describe('reading them', () => {
    it('says that it loads', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), restaurant: () => NEVER });
      await app.goTo('/hours');

      expect(page(app)).toContain('Loading your hours');
      expect(app.root.querySelector('main input')).toBeNull();
    });

    it('explains a failure, and reads again', async () => {
      const answers = [offline, () => of(OPEN)];
      const app = await open({ restaurant: () => (answers.shift() ?? offline)() });
      expect(text(app.root.querySelector('main [role="alert"]'))).toContain('We couldn’t load your hours');

      await app.press('Try again');

      expect(field(app, 'Opens').value).toBe('12:00');
    });

    it('keeps the last ones with their buttons off while the connection is lost', async () => {
      const app = await open({ orders: reads([order(41)], offline) });

      await wait(app, 10);

      expect(page(app)).toContain('Charcoal grill in Zamalek since 1987.');
      for (const name of ['Save hours', 'Pause orders', 'Edit']) expect(app.findButton(name)?.disabled, name).toBe(true);
    });

    it('shows the other kitchen when the device changes', async () => {
      const app = await open({
        restaurants: () => of([CAIRO_GRILL, { ...DOKKI, isPaused: false }]),
        restaurant: ({ restaurantId }) =>
          of(restaurantId === 1 ? OPEN : { ...detailsOf(DOKKI), isPaused: false, openingHours: { opensAt: '09:00:00', closesAt: '17:00:00' } }),
      });
      await app.press('Cairo Grill');
      await app.press('Your account');
      await app.press('Cairo Grill, Dokki');

      expect(field(app, 'Opens').value).toBe('09:00');
    });
  });
});
