import { TestBed } from '@angular/core/testing';
import { ProductResponse } from '@talabat/api-owner';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import { failure, offline, order, reads } from '../testing/kitchen-orders';
import { CAIRO_GRILL, DOKKI, openOwnerApp } from '../testing/open-owner-app';

/** The menu (specs/009 D24 to D26; boards 32, 38 and 39; test catalogue 31 to 35). */
describe('The menu', () => {
  type Setup = Parameters<typeof openOwnerApp>[0];
  type App = Awaited<ReturnType<typeof openOwnerApp>>;

  const dish = (id: number, name: string, changes: Partial<ProductResponse> = {}): ProductResponse => ({
    id,
    name,
    description: `What is in ${name}`,
    price: 95,
    isAvailable: true,
    imageUrl: null,
    ...changes,
  });
  const SHAWARMA = dish(2, 'Chicken Shawarma', { description: 'Off the spit, garlic sauce, pickles.' });
  const HUMMUS = dish(5, 'Hummus', { price: 40 });
  const SOUP = dish(9, 'Lentil Soup', { price: 45.5, imageUrl: '/images/catalog/products/lentil-soup.webp' });
  const GRILL = dish(1, 'Mixed Grill Plate', { price: 185, isAvailable: false });
  const MENU = [SHAWARMA, HUMMUS, SOUP, GRILL];
  const refused = (code: Parameters<typeof failure>[0]) => (): Observable<never> => throwError(() => failure(code));

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
    localStorage.clear();
  });

  async function openMenu(setup: Partial<Setup> = {}, url = '/menu'): Promise<App> {
    const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), products: () => of(MENU), ...setup });
    await app.goTo(url);
    return app;
  }
  /** The menu with a clock that only the test moves. */
  async function openWithClock(setup: Partial<Setup> = {}): Promise<App> {
    vi.useFakeTimers();
    return openMenu(setup);
  }
  async function pass(app: App, seconds: number): Promise<void> {
    await vi.advanceTimersByTimeAsync(seconds * 1000);
    await app.settle();
  }

  const text = (element: Element | null | undefined): string => element?.textContent.replace(/\s+/g, ' ').trim() ?? '';
  const page = (app: App): string => text(app.root.querySelector('main'));
  /** The groups as a person reads them: each heading with the dishes under it. */
  const groups = (app: App): Record<string, string[]> =>
    Object.fromEntries(
      Array.from(app.root.querySelectorAll('main section')).map((section) => [
        text(section.querySelector('h2')),
        Array.from(section.querySelectorAll('li h3')).map((name) => text(name)),
      ]),
    );
  const row = (app: App, name: string): HTMLElement | undefined =>
    Array.from(app.root.querySelectorAll<HTMLElement>('main section li')).find((item) => text(item.querySelector('h3')) === name);
  function switchOf(app: App, name: string): HTMLButtonElement {
    const control = row(app, name)?.querySelector<HTMLButtonElement>('[role="switch"]');
    if (!control) throw new Error(`"${name}" has no switch`);
    return control;
  }
  const isOn = (app: App, name: string): boolean => switchOf(app, name).getAttribute('aria-checked') === 'true';
  async function flip(app: App, name: string): Promise<void> {
    switchOf(app, name).click();
    await app.settle();
  }
  async function openDish(app: App, name: string): Promise<void> {
    row(app, name)?.querySelector('a')?.click();
    await app.settle();
  }

  const form = (app: App) => app.root.querySelector('main form');
  function field(app: App, label: string): HTMLInputElement {
    const input = Array.from(form(app)?.querySelectorAll('input') ?? []).find((entry) => text(entry.labels?.[0]).startsWith(label));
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
  /** What a screen reader says about a field besides its name. */
  const problemOf = (app: App, label: string): string | null => {
    const input = field(app, label);
    return input.getAttribute('aria-invalid') === 'true'
      ? text(document.getElementById(input.getAttribute('aria-describedby') ?? ''))
      : null;
  };
  const undo = (app: App): HTMLButtonElement | undefined => app.findButton('Undo');
  const spoken = (app: App): string => text(app.root.querySelector('main [role="status"]'));

  describe('reading it', () => {
    it('puts the dishes that are off at the top, and keeps the order of the server', async () => {
      const app = await openMenu();

      expect(app.productsApi.getProducts).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1 });
      expect(groups(app)).toEqual({
        'Off now, 1': ['Mixed Grill Plate'],
        'On the menu, 3': ['Chicken Shawarma', 'Hummus', 'Lentil Soup'],
      });
      expect(isOn(app, 'Mixed Grill Plate')).toBe(false);
      expect(text(row(app, 'Lentil Soup'))).toContain('EGP 45.50');
    });

    it('has no group without a dish', async () => {
      const app = await openMenu({ products: () => of([SHAWARMA]) });
      expect(Object.keys(groups(app))).toEqual(['On the menu, 1']);
    });

    it('shows the photo from where the photos are, and says when a dish has none', async () => {
      const app = await openMenu();

      expect(row(app, 'Lentil Soup')?.querySelector('img')?.src).toBe(
        'https://photos.example.test/images/catalog/products/lentil-soup.webp',
      );
      expect(text(row(app, 'Lentil Soup'))).not.toContain('No photo yet');
      expect(text(row(app, 'Hummus'))).toContain('No photo yet');
      expect(row(app, 'Hummus')?.querySelector('img')).toBeNull();
    });

    it('says that it loads', async () => {
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL]), products: () => NEVER });
      void app.router.navigateByUrl('/menu');

      await vi.waitFor(() => {
        TestBed.tick();
        expect(page(app)).toContain('Loading the menu');
      });
      expect(app.root.querySelector('main section')).toBeNull();
    });

    it('explains a failure, and reads again', async () => {
      const answers = [offline, () => of(MENU)];
      const app = await openMenu({ products: () => (answers.shift() ?? offline)() });
      expect(text(app.root.querySelector('main [role="alert"]'))).toContain('We couldn’t load your menu');
      expect(app.findButton('New dish')).toBeUndefined();

      await app.press('Try again');
      expect(Object.keys(groups(app))).toEqual(['Off now, 1', 'On the menu, 3']);
    });

    it('greys the menu and turns its switches off while the connection is lost', async () => {
      vi.useFakeTimers();
      const app = await openMenu({ orders: reads([], offline) });
      await pass(app, 10);

      expect(page(app)).toContain('Chicken Shawarma');
      expect(switchOf(app, 'Hummus').disabled).toBe(true);
    });

    it('is read again when the connection is back', async () => {
      const answers = [() => of(MENU), () => of([SHAWARMA])];
      const app = await openWithClock({ orders: reads([], offline, []), products: () => (answers.shift() ?? offline)() });
      await pass(app, 10);
      expect(page(app)).toContain('Hummus');

      await pass(app, 20);

      expect(groups(app)).toEqual({ 'On the menu, 1': ['Chicken Shawarma'] });
    });

    it('loads by itself when the connection is back', async () => {
      const answers = [offline, () => of([SHAWARMA])];
      const app = await openWithClock({ orders: reads(offline, []), products: () => (answers.shift() ?? offline)() });
      expect(page(app)).toContain('We couldn’t load your menu');

      await pass(app, 20);

      expect(groups(app)).toEqual({ 'On the menu, 1': ['Chicken Shawarma'] });
    });

    it('sends nothing from a form or an undo while the connection is lost', async () => {
      vi.useFakeTimers();
      const app = await openMenu({ orders: reads([], offline) }, '/menu/5');
      await pass(app, 5);
      await flip(app, 'Lentil Soup');
      await pass(app, 5);

      for (const name of ['Save changes', 'Delete this dish', 'Undo']) expect(app.findButton(name)?.disabled, name).toBe(true);
    });

    it('reads the menu again on every visit, and keeps the last one when that fails', async () => {
      const answers = [() => of(MENU), offline];
      const app = await openMenu({ products: () => (answers.shift() ?? offline)() });
      await app.goTo('/orders');
      await app.goTo('/menu');

      expect(app.productsApi.getProducts).toHaveBeenCalledTimes(2);
      expect(groups(app)['On the menu, 3']).toContain('Hummus');
    });
  });

  describe('the switch', () => {
    it('turns a dish off once, when the server confirms, and Undo turns it on again', async () => {
      const answer = new Subject<unknown>();
      const app = await openWithClock({ turnOff: () => answer });
      const control = switchOf(app, 'Lentil Soup');
      control.click();
      control.click();
      await app.settle();
      expect(app.productsApi.markProductUnavailable).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, productId: 9 });
      expect(isOn(app, 'Lentil Soup')).toBe(true);
      expect(undo(app)).toBeUndefined();

      answer.next({});
      answer.complete();
      await app.settle();
      expect(isOn(app, 'Lentil Soup')).toBe(false);
      expect(spoken(app)).toBe('Lentil Soup is off. Customers can’t order it now');

      await pass(app, 9);
      await app.press('Undo');
      expect(app.productsApi.markProductAvailable).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, productId: 9 });
      expect(isOn(app, 'Lentil Soup')).toBe(true);
      expect(undo(app)).toBeUndefined();
      await pass(app, 11);
      expect(groups(app)['On the menu, 3']).toContain('Lentil Soup');
    });

    it('counts ten seconds, and moves the dish to the top only then', async () => {
      const app = await openWithClock();
      await flip(app, 'Lentil Soup');
      expect(text(undo(app))).toContain('0:10');

      await pass(app, 2);
      expect(text(undo(app))).toContain('0:08');
      await pass(app, 7);
      expect(groups(app)).toEqual({
        'Off now, 1': ['Mixed Grill Plate'],
        'On the menu, 3': ['Chicken Shawarma', 'Hummus', 'Lentil Soup'],
      });

      await pass(app, 1);
      expect(undo(app)).toBeUndefined();
      expect(groups(app)).toEqual({
        'Off now, 2': ['Lentil Soup', 'Mixed Grill Plate'],
        'On the menu, 2': ['Chicken Shawarma', 'Hummus'],
      });
    });

    it('keeps the place of a dish that is turned on, too', async () => {
      const app = await openWithClock();
      await flip(app, 'Mixed Grill Plate');

      expect(spoken(app)).toBe('Mixed Grill Plate is on. Customers can order it again');
      expect(groups(app)['Off now, 1']).toEqual(['Mixed Grill Plate']);
      await pass(app, 10);
      expect(Object.keys(groups(app))).toEqual(['On the menu, 4']);
    });

    it('settles the first dish when a second one is switched', async () => {
      const app = await openWithClock();
      await flip(app, 'Lentil Soup');
      await pass(app, 5);
      await flip(app, 'Hummus');

      expect(spoken(app)).toContain('Hummus is off');
      expect(text(undo(app))).toContain('0:10');
      expect(groups(app)).toEqual({
        'Off now, 2': ['Lentil Soup', 'Mixed Grill Plate'],
        'On the menu, 2': ['Chicken Shawarma', 'Hummus'],
      });
      await app.press('Undo');
      expect(app.productsApi.markProductAvailable).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, productId: 5 });
    });

    it('takes the same switch back as an undo, so the dish keeps its place', async () => {
      const app = await openWithClock();
      await flip(app, 'Lentil Soup');
      await flip(app, 'Lentil Soup');

      expect(app.productsApi.markProductAvailable).toHaveBeenCalledOnce();
      expect(undo(app)).toBeUndefined();
      expect(groups(app)['On the menu, 3']).toContain('Lentil Soup');
    });

    it('stays as it is after a failure, says so, and repeats nothing', async () => {
      const app = await openWithClock({ turnOff: offline });
      await flip(app, 'Hummus');
      await pass(app, 5);

      expect(isOn(app, 'Hummus')).toBe(true);
      expect(text(row(app, 'Hummus')?.querySelector('[role="alert"]'))).toBe('That didn’t go through. Try again.');
      expect(undo(app)).toBeUndefined();
      expect(app.productsApi.markProductUnavailable).toHaveBeenCalledOnce();
    });

    it('keeps the strip when an undo fails, so it can be tried again', async () => {
      const answers = [MENU, [SHAWARMA, { ...HUMMUS, isAvailable: false }, SOUP, GRILL]];
      const app = await openWithClock({ products: () => of(answers.shift() ?? []), turnOn: offline });
      await flip(app, 'Hummus');
      await pass(app, 8);
      await app.press('Undo');

      expect(isOn(app, 'Hummus')).toBe(false);
      expect(text(undo(app))).toContain('0:10');
      expect(text(row(app, 'Hummus')?.querySelector('[role="alert"]'))).toBe('That didn’t go through. Try again.');
    });

    it('says when the dish is no longer on the menu, and reads the menu again', async () => {
      const answers = [MENU, [SHAWARMA]];
      const app = await openMenu({ products: () => of(answers.shift() ?? []), turnOff: refused('ProductNotFound') });
      await flip(app, 'Hummus');

      expect(text(app.root.querySelector('main [role="alert"]'))).toBe('Hummus isn’t on the menu any more.');
      expect(groups(app)).toEqual({ 'On the menu, 1': ['Chicken Shawarma'] });
    });

    it('does not bring that dish back when another switch is confirmed before the new menu', async () => {
      const slow = new Subject<ProductResponse[]>();
      const answers = [() => of(MENU), () => slow, () => of([SHAWARMA, { ...SOUP, isAvailable: false }])];
      let turns = 0;
      const app = await openMenu({
        products: () => (answers.shift() ?? offline)(),
        turnOff: () => (turns++ === 0 ? refused('ProductNotFound')() : of({})),
      });
      await flip(app, 'Hummus');
      expect(row(app, 'Hummus')).toBeUndefined();
      await flip(app, 'Lentil Soup');

      expect(app.productsApi.getProducts).toHaveBeenCalledTimes(3);
      expect(groups(app)).toEqual({ 'On the menu, 2': ['Chicken Shawarma', 'Lentil Soup'] });
      expect(isOn(app, 'Lentil Soup')).toBe(false);
    });

    it('shows what the server has when an answer was lost on the way', async () => {
      const answers = [MENU, [SHAWARMA, { ...HUMMUS, isAvailable: false }, SOUP, GRILL]];
      const app = await openMenu({ products: () => of(answers.shift() ?? []), turnOff: offline });
      await flip(app, 'Hummus');

      expect(isOn(app, 'Hummus')).toBe(false);
      expect(row(app, 'Hummus')?.querySelector('[role="alert"]')).toBeNull();
    });

    it('keeps the undo, and what went wrong, for when the person comes back', async () => {
      const answer = new Subject<unknown>();
      const switched = [SHAWARMA, HUMMUS, SOUP, { ...GRILL, isAvailable: true }];
      const answers = [MENU, switched, switched];
      const app = await openWithClock({ products: () => of(answers.shift() ?? []), turnOff: () => answer });
      await flip(app, 'Mixed Grill Plate');
      switchOf(app, 'Hummus').click();
      await app.goTo('/orders');
      answer.error(failure('Unknown', true));
      await pass(app, 3);
      await app.goTo('/menu');

      expect(text(undo(app))).toContain('0:07');
      expect(text(row(app, 'Hummus')?.querySelector('[role="alert"]'))).toBe('That didn’t go through. Try again.');
    });

    it('keeps the keyboard focus on the switch when its dish moves to the top', async () => {
      const app = await openWithClock();
      switchOf(app, 'Lentil Soup').focus();
      await flip(app, 'Lentil Soup');
      await pass(app, 10);

      expect(document.activeElement).toBe(switchOf(app, 'Lentil Soup'));
    });

    it('gives the keyboard focus from Undo back to the switch', async () => {
      const app = await openWithClock();
      await flip(app, 'Lentil Soup');
      undo(app)?.focus();
      await app.press('Undo');

      expect(document.activeElement).toBe(switchOf(app, 'Lentil Soup'));
    });

    it('forgets the strip of a kitchen that is no longer the one of this device', async () => {
      localStorage.setItem('talabat.owner.kitchen', '1');
      const app = await openOwnerApp({ restaurants: () => of([CAIRO_GRILL, DOKKI]), products: () => of(MENU) });
      await app.goTo('/menu');
      await flip(app, 'Hummus');
      expect(undo(app)).toBeDefined();

      await app.press('Your account');
      await app.press('Cairo Grill, Dokki');
      expect(app.productsApi.getProducts).toHaveBeenLastCalledWith({ restaurantId: 2 });
      expect(undo(app)).toBeUndefined();
    });
  });

  describe('a new dish', () => {
    it('is on the menu as soon as it is saved', async () => {
      const app = await openMenu({ addDish: ({ productRequest }) => of(dish(12, productRequest.name, productRequest)) });
      const link = Array.from(app.root.querySelectorAll('a')).find((entry) => text(entry) === 'New dish');
      link?.click();
      await app.settle();
      expect(app.router.url).toBe('/menu/new');
      expect(page(app)).toContain('Photos can’t be added yet. It shows “No photo yet” to you only.');
      expect(app.findButton('Delete this dish')).toBeUndefined();

      await write(app, { Name: ' Fattoush ', 'What’s in it': 'Tomato, mint, bread', Price: '55.5' });
      await app.press('Add to the menu');

      expect(app.productsApi.addProduct).toHaveBeenCalledExactlyOnceWith({
        restaurantId: 1,
        productRequest: { name: 'Fattoush', description: 'Tomato, mint, bread', price: 55.5 },
      });
      expect(app.router.url).toBe('/menu');
      expect(form(app)).toBeNull();
      expect(groups(app)['On the menu, 4']).toEqual(['Chicken Shawarma', 'Fattoush', 'Hummus', 'Lentil Soup']);
    });

    it('needs all three fields, and sends nothing without them', async () => {
      const app = await openMenu({}, '/menu/new');
      expect(problemOf(app, 'Name')).toBeNull();
      await app.press('Add to the menu');

      expect(problemOf(app, 'Name')).toBe('Write a name.');
      expect(problemOf(app, 'What’s in it')).toBe('Write what’s in it.');
      expect(problemOf(app, 'Price')).toBe('Write a price.');
      expect(app.productsApi.addProduct).not.toHaveBeenCalled();

      await write(app, { Name: '   ' });
      expect(problemOf(app, 'Name')).toBe('Write a name.');
    });

    it.each(['0', '0.00', '-5', '12.345', 'forty', '1,000'])('refuses the price "%s"', async (price) => {
      const app = await openMenu({}, '/menu/new');
      await write(app, { Name: 'Fattoush', 'What’s in it': 'Mint', Price: price });
      await app.press('Add to the menu');

      expect(problemOf(app, 'Price')).toBe('Write the price in numbers, such as 45 or 45.50.');
      expect(app.productsApi.addProduct).not.toHaveBeenCalled();
    });

    it('says under the name that it is taken, until the name changes', async () => {
      const app = await openMenu({ addDish: refused('DuplicateProduct') }, '/menu/new');
      await write(app, { Name: 'Hummus', 'What’s in it': 'Chickpeas', Price: '45' });
      await app.press('Add to the menu');

      expect(app.router.url).toBe('/menu/new');
      expect(problemOf(app, 'Name')).toBe('You already have a dish called Hummus.');
      expect(field(app, 'What’s in it').value).toBe('Chickpeas');
      expect(field(app, 'Price').value).toBe('45');

      await write(app, { Name: 'Hummus with beef' });
      expect(problemOf(app, 'Name')).toBeNull();
    });

    it.each([
      ['Unknown', 'That didn’t go through. Try again.'],
      ['ValidationFailed', 'Check the name, what’s in it and the price.'],
    ] as const)('keeps everything after a refusal (%s)', async (code, words) => {
      const app = await openMenu({ addDish: refused(code) }, '/menu/new');
      await write(app, { Name: 'Fattoush', 'What’s in it': 'Mint', Price: '45' });
      await app.press('Add to the menu');

      expect(text(form(app)?.querySelector('[role="alert"]'))).toBe(words);
      expect(field(app, 'Name').value).toBe('Fattoush');
      expect(app.findButton('Add to the menu')?.disabled).toBe(false);
    });

    it('shows a dish whose answer was lost, so its name is not a riddle', async () => {
      const answers = [MENU, [...MENU, dish(12, 'Vine Leaves')]];
      const app = await openMenu({ products: () => of(answers.shift() ?? []), addDish: offline }, '/menu/new');
      await write(app, { Name: 'Vine Leaves', 'What’s in it': 'Rice', Price: '90' });
      await app.press('Add to the menu');

      expect(groups(app)['On the menu, 4']).toContain('Vine Leaves');
      expect(field(app, 'Name').value).toBe('Vine Leaves');
    });
  });

  describe('changing a dish', () => {
    it('starts with what the dish has, and saves it', async () => {
      const app = await openMenu({
        changeDish: ({ productId, productRequest }) => of(dish(productId, productRequest.name, productRequest)),
      });
      await openDish(app, 'Chicken Shawarma');
      expect(app.router.url).toBe('/menu/2');
      expect(text(form(app)?.closest('aside')?.querySelector('h2'))).toBe('Chicken Shawarma');
      expect([field(app, 'Name').value, field(app, 'What’s in it').value, field(app, 'Price').value]).toEqual([
        'Chicken Shawarma',
        'Off the spit, garlic sauce, pickles.',
        '95',
      ]);
      expect(page(app)).toContain('Anyone with it on their tray pays the new price at checkout.');

      await write(app, { Price: '105' });
      await app.press('Save changes');
      expect(app.productsApi.updateProduct).toHaveBeenCalledExactlyOnceWith({
        restaurantId: 1,
        productId: 2,
        productRequest: { name: 'Chicken Shawarma', description: 'Off the spit, garlic sauce, pickles.', price: 105 },
      });
      expect(app.router.url).toBe('/menu');
      expect(text(row(app, 'Chicken Shawarma'))).toContain('EGP 105');
    });

    it('needs all three fields, and says when the name is taken', async () => {
      const app = await openMenu({ changeDish: refused('DuplicateProduct') }, '/menu/2');
      await write(app, { Name: '', 'What’s in it': ' ', Price: '' });
      await app.press('Save changes');
      expect([problemOf(app, 'Name'), problemOf(app, 'What’s in it'), problemOf(app, 'Price')]).toEqual([
        'Write a name.',
        'Write what’s in it.',
        'Write a price.',
      ]);
      expect(app.productsApi.updateProduct).not.toHaveBeenCalled();

      await write(app, { Name: 'Hummus', 'What’s in it': 'Chickpeas', Price: '45' });
      await app.press('Save changes');
      expect(problemOf(app, 'Name')).toBe('You already have a dish called Hummus.');
    });

    it('shows each dish its own values when another one is opened beside it', async () => {
      const app = await openMenu({}, '/menu/2');
      await write(app, { Name: 'Half a name' });
      await openDish(app, 'Lentil Soup');

      expect(field(app, 'Name').value).toBe('Lentil Soup');
      expect(field(app, 'Price').value).toBe('45.50');
    });

    it('keeps what was typed when the same dish is switched off', async () => {
      const app = await openMenu({}, '/menu/2');
      await write(app, { Name: 'Shawarma, chicken' });
      await flip(app, 'Chicken Shawarma');

      expect(isOn(app, 'Chicken Shawarma')).toBe(false);
      expect(field(app, 'Name').value).toBe('Shawarma, chicken');
    });

    it('closes without a change', async () => {
      const app = await openMenu({}, '/menu/2');
      await write(app, { Name: 'Something else' });
      await app.press('Back to the menu');

      expect(app.router.url).toBe('/menu');
      expect(form(app)).toBeNull();
      expect(app.productsApi.updateProduct).not.toHaveBeenCalled();
      expect(groups(app)['On the menu, 3']).toContain('Chicken Shawarma');
    });

    it('tells the menu when it was not saved and another dish is open by then', async () => {
      const answer = new Subject<ProductResponse>();
      const app = await openMenu({ changeDish: () => answer }, '/menu/2');
      app.findButton('Save changes')?.click();
      await openDish(app, 'Hummus');
      answer.error(failure('Unknown', true));
      await app.settle();

      expect(app.router.url).toBe('/menu/5');
      expect(page(app)).toContain('Chicken Shawarma wasn’t saved. Open it and try again.');
    });

    it('stays on the other dish when the first one is saved late', async () => {
      const answer = new Subject<ProductResponse>();
      const app = await openMenu({ changeDish: () => answer }, '/menu/2');
      app.findButton('Save changes')?.click();
      await openDish(app, 'Hummus');
      answer.next({ ...SHAWARMA, price: 105 });
      answer.complete();
      await app.settle();

      expect(app.router.url).toBe('/menu/5');
      expect(text(row(app, 'Chicken Shawarma'))).toContain('EGP 105');
    });

    it('goes to the menu from the address of a dish that is gone, and says so', async () => {
      const app = await openMenu({}, '/menu/77');

      expect(app.router.url).toBe('/menu');
      expect(text(app.root.querySelector('main [role="alert"]'))).toBe('That dish isn’t on the menu any more.');
      expect(form(app)).toBeNull();
    });

    it('goes back to the menu when somebody else deleted the dish before it was saved', async () => {
      const answers = [MENU, [SHAWARMA]];
      const app = await openMenu({ products: () => of(answers.shift() ?? []), changeDish: refused('ProductNotFound') }, '/menu/5');
      await app.press('Save changes');

      expect(app.router.url).toBe('/menu');
      expect(text(app.root.querySelector('main [role="alert"]'))).toBe('Hummus isn’t on the menu any more.');
    });

    it('says nothing in one kitchen about a dish of another', async () => {
      localStorage.setItem('talabat.owner.kitchen', '1');
      const answer = new Subject<ProductResponse>();
      const app = await openMenu({ restaurants: () => of([CAIRO_GRILL, DOKKI]), changeDish: () => answer }, '/menu/2');
      app.findButton('Save changes')?.click();
      await app.settle();
      await app.press('Your account');
      await app.press('Cairo Grill, Dokki');
      answer.error(failure('Unknown', true));
      await app.settle();

      expect(app.router.url).toBe('/menu');
      expect(page(app)).not.toContain('wasn’t saved');
    });

    it.each(['/menu/soup', '/menu/2/more'])('has no page at %s', async (url) => {
      const app = await openMenu({}, url);
      expect(app.heading()).toBe('Page not found');
    });
  });

  describe('deleting a dish', () => {
    it('asks first, and deletes for good', async () => {
      const app = await openMenu({}, '/menu/5');
      await app.press('Delete this dish');
      expect(text(app.dialog()?.querySelector('h2'))).toBe('Delete Hummus?');
      expect(text(app.dialog())).toContain('It can’t be brought back. If it has only run out, turn it off instead.');
      expect(app.productsApi.removeProduct).not.toHaveBeenCalled();

      await app.press('Delete it');
      expect(app.productsApi.removeProduct).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, productId: 5 });
      await vi.waitFor(() => expect(app.dialog()).toBeNull());
      await app.settle();
      expect(app.router.url).toBe('/menu');
      expect(app.root.querySelector('main [role="alert"]')).toBeNull();
      expect(groups(app)['On the menu, 2']).toEqual(['Chicken Shawarma', 'Lentil Soup']);
    });

    it('turns it off instead, with the same ten seconds to undo', async () => {
      const app = await openMenu({}, '/menu/5');
      await app.press('Delete this dish');
      await app.press('Turn it off');
      await vi.waitFor(() => expect(app.dialog()).toBeNull());
      await app.settle();

      expect(app.productsApi.removeProduct).not.toHaveBeenCalled();
      expect(app.productsApi.markProductUnavailable).toHaveBeenCalledExactlyOnceWith({ restaurantId: 1, productId: 5 });
      expect(app.router.url).toBe('/menu');
      expect(isOn(app, 'Hummus')).toBe(false);
      expect(undo(app)).toBeDefined();
    });

    it('offers to keep a dish that is off already', async () => {
      const app = await openMenu({}, '/menu/1');
      await app.press('Delete this dish');

      expect(app.findButton('Turn it off')).toBeUndefined();
      expect(text(app.dialog())).toContain('It can’t be brought back. It’s off already, so nobody can order it.');
      await app.press('Keep it');
      expect(app.dialog()).toBeNull();
      expect(app.router.url).toBe('/menu/1');
    });

    it('stays open after a failure and says so', async () => {
      const app = await openMenu({ removeDish: offline }, '/menu/5');
      await app.press('Delete this dish');
      await app.press('Delete it');

      expect(text(app.dialog()?.querySelector('[role="alert"]'))).toBe('That didn’t go through. Try again.');
      expect(app.findButton('Delete it')?.disabled).toBe(false);
      expect(page(app)).toContain('Hummus');
    });

    it('is done when somebody else has deleted it already', async () => {
      const app = await openMenu({ removeDish: refused('ProductNotFound') }, '/menu/5');
      await app.press('Delete this dish');
      await app.press('Delete it');
      await vi.waitFor(() => expect(app.dialog()).toBeNull());
      await app.settle();

      expect(row(app, 'Hummus')).toBeUndefined();
    });
  });

  describe('an empty menu', () => {
    it('says what to do, with the form open beside it, and takes the first dish', async () => {
      const app = await openMenu({
        products: () => of([]),
        addDish: ({ productRequest }) => of(dish(12, productRequest.name, productRequest)),
      });
      expect(page(app)).toContain('Nothing on the menu yet');
      expect(page(app)).toContain('Add your first dish. Customers see it as soon as you save it.');

      await write(app, { Name: 'Hummus', 'What’s in it': 'Chickpeas, tahini, lemon', Price: '40' });
      await app.press('Add to the menu');
      expect(groups(app)).toEqual({ 'On the menu, 1': ['Hummus'] });
      expect(form(app)).toBeNull();
    });

    it.each(['/menu', '/menu/new'])('closes the form at %s, and opens it again from "New dish"', async (url) => {
      const app = await openMenu({ products: () => of([]) }, url);
      await app.press('Back to the menu');
      expect(form(app)).toBeNull();

      Array.from(app.root.querySelectorAll('a')).find((entry) => text(entry) === 'New dish')?.click();
      await app.settle();
      expect(form(app)).not.toBeNull();
    });
  });

  it('keeps the order bar beside every part of the menu', async () => {
    const app = await openMenu({ orders: () => of([order(43)]) }, '/menu/2');
    expect(text(app.root.querySelector('[aria-label="Waiting orders"]'))).toContain('43');
  });
});
