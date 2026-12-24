import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CartResponse, MenuResponse, OrderSummaryDto, ProfileResponse, RestaurantOpenState } from '@talabat/api-customer';
import { NEVER, Observable, Subject, of, throwError } from 'rxjs';

import { AppErrorCode } from './core/errors/app-error';
import {
  AppOptions,
  ProfileServer,
  TrayServer,
  closedMenu,
  egp,
  failure,
  kitchen,
  lostAnswer,
  mona,
  openApp,
  openMenu,
  pausedMenu,
  plate,
  sentOrder,
  shawarma,
  tawook,
} from './testing/customer-app';

/**
 * The tray: cart and checkout on one page (specs/008, tests 28 to 35, and issue #69). The routes, the shell, the pages
 * and the stores are real; only the generated services, the width of the window and the auth store are doubles.
 */
const SEND = 'Send to the kitchen EGP 465';
const cairoGrill = kitchen(7, 'Cairo Grill', RestaurantOpenState.Open);
const nilePizza = kitchen(8, 'Nile Pizza', RestaurantOpenState.Open);

const twoDishes = (): TrayServer => new TrayServer().holds(7, plate.id, 2).holds(7, shawarma.id, 1);
const withTawook = (): TrayServer => twoDishes().holds(7, tawook.id, 1);
const noAddress = (): ProfileServer => new ProfileServer({ ...mona, phoneNumber: '+20 100 555 0142', addresses: [] });

type App = Awaited<ReturnType<typeof openApp>>;

const openTray = (options: AppOptions = {}): Promise<App> =>
  openApp('/cart', { signedIn: true, tray: twoDishes(), ...options });

/** The lines of the tray, as a person reads them. */
const lines = (app: App, within: Element = app.host): string[] =>
  Array.from(within.querySelectorAll('ul[aria-label="Dishes on your tray"] > li')).map((line) => app.text(line));
const lineOf = (app: App, name: string): HTMLElement => {
  const line = Array.from(app.host.querySelectorAll<HTMLElement>('ul[aria-label="Dishes on your tray"] > li')).find((li) =>
    app.text(li).includes(name),
  );
  if (!line) throw new Error(`no line "${name}" on: ${app.text()}`);
  return line;
};
const linkTo = (app: App, name: string, within: ParentNode = app.host): string | null | undefined =>
  Array.from(within.querySelectorAll('a')).find((link) => app.nameOf(link) === name)?.getAttribute('href');
const deliveredTo = (app: App): unknown[] =>
  app.checkout.mock.calls.map((call: unknown[]) => (call[0] as { checkoutRequest: { deliveryAddressId: number } }).checkoutRequest);

const choose = async (app: App, words: string): Promise<void> => {
  const option = Array.from(app.sheet()?.querySelectorAll('label') ?? []).find((label) => app.text(label).includes(words));
  option?.querySelector('input')?.click();
  await app.settle();
};

/** Moves the clock, not the timers. */
const later = (milliseconds: number): void => {
  const now = Date.now();
  vi.spyOn(Date, 'now').mockReturnValue(now + milliseconds);
};

/** Catches the timers of exactly this length, to let them ring when the test says so and not when a busy machine does. */
const holdTimers = (milliseconds: number): (() => void)[] => {
  const held: (() => void)[] = [];
  const setTimer = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation(((ring: () => void, delay?: number, ...rest: unknown[]) => {
    if (delay !== milliseconds) return setTimer(ring, delay, ...rest);
    held.push(ring);
    return 0;
  }) as unknown as typeof setTimeout);
  return held;
};

const forgetEverything = (): void => {
  vi.restoreAllMocks();
  sessionStorage.clear();
  localStorage.clear();
};
beforeEach(forgetEverything);
afterEach(forgetEverything);

describe('28: one page for the dishes, the door and the money', () => {
  it('shows the lines, the default address and the total the API sent', async () => {
    const app = await openTray();

    expect(app.text(app.host.querySelector('h1'))).toBe('Your tray');
    expect(lines(app)).toHaveLength(2);
    expect(lines(app)[0]).toContain('Mixed Grill Plate');
    expect(lines(app)[0]).toContain('EGP 370');
    expect(lines(app)[1]).toContain('Chicken Shawarma');
    expect(lines(app)[1]).toContain('EGP 95.50');
    expect(app.text()).toContain('14, 26 July Street');
    expect(app.text()).toContain('Floor 3, Cairo');
    expect(app.text()).toContain('You pay');
    expect(app.text()).toContain('Cash, at your door');
    expect(app.button(SEND)).toBeDefined();
    expect(app.text()).toContain('You can cancel until Cairo Grill says yes.');
  });

  it('adds nothing up: a total that is not the sum of its lines is shown as it came', async () => {
    const tray = twoDishes();
    tray.total = 400.5;
    const app = await openTray({ tray });

    expect(app.button('Send to the kitchen EGP 400.50')).toBeDefined();
    expect(app.text()).not.toContain('EGP 465');

    tray.total = 611;
    await app.press('Add one more Chicken Shawarma');
    expect(app.button('Send to the kitchen EGP 611')).toBeDefined();
    expect(app.text()).not.toContain('EGP 400.50');
  });

  it('reads the menu of the tray’s kitchen once when it opens, and shows its photos', async () => {
    const app = await openTray();

    expect(app.catalog.getRestaurantMenu.mock.calls).toEqual([[{ restaurantId: 7 }]]);
    expect(lineOf(app, plate.name).querySelector('img')?.getAttribute('src')).toBe(plate.imageUrl);
    expect(lineOf(app, shawarma.name).querySelector('img')).toBeNull();
  });

  it('reads the tray and the menu again every time it opens', async () => {
    const app = await openTray();
    await app.goTo('/orders');
    app.tray.holds(7, plate.id, 5);
    app.catalog.getRestaurantMenu.mockReturnValue(of(closedMenu));

    await app.goTo('/cart');

    expect(app.text(lineOf(app, plate.name))).toContain('5');
    expect(app.text()).toContain('Cairo Grill has closed');
  });

  it('reads both again when the customer comes back to this tab', async () => {
    const app = await openTray();
    app.tray.holds(7, plate.id, 5);
    app.tray.total = 1020;

    document.dispatchEvent(new Event('visibilitychange'));

    await app.until(() => app.button('Send to the kitchen EGP 1,020'));
    expect(app.catalog.getRestaurantMenu).toHaveBeenCalledTimes(2);
  });

  it('is where an old link to the checkout leads', async () => {
    const app = await openApp('/checkout', { signedIn: true, tray: twoDishes() });

    expect(app.url()).toBe('/cart');
    expect(app.button(SEND)).toBeDefined();
  });

  it('sends the tray to the default address and opens the order', async () => {
    const app = await openTray();

    await app.press(SEND);
    await app.until(() => app.url() === `/orders/${sentOrder.id}`);

    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 2 }]);
    const placed = app.host.querySelector('[data-testid="order-placed"]');
    expect(app.text(placed)).toContain('Order placed');
    expect(placed?.getAttribute('role')).toBe('status');
    // On a phone the order has its own top row (board 62), so the way to the tray is one page further.
    await app.goTo('/orders');
    expect(app.trayLink()?.getAttribute('aria-label')).toBe('Your tray, empty');
  });

  it('has the way back to the kitchen and the kitchen’s name on top of a phone, and no tabs', async () => {
    const app = await openTray();

    expect(linkTo(app, 'Back to Cairo Grill')).toBe('/restaurants/7');
    expect(linkTo(app, 'Add more from Cairo Grill')).toBe('/restaurants/7');
    expect(app.host.querySelector('nav[aria-label="Main navigation"]')).toBeNull();
  });

  it('leaves "Sign out" to "You" on a wide screen too', async () => {
    const app = await openTray({ wide: true });
    expect(app.button('Sign out')).toBeUndefined();
    expect(linkTo(app, 'You')).toBe('/profile');
  });

  it('says that it is empty, and where to start', async () => {
    const app = await openTray({ tray: new TrayServer() });

    expect(app.text()).toContain('Your tray is empty');
    expect(app.text()).toContain('Pick a kitchen and add a dish.');
    expect(app.catalog.getRestaurantMenu).not.toHaveBeenCalled();
    await app.press('See who’s open');
    expect(app.url()).toBe('/restaurants');
  });

  it('says that it is loading, and what to do when it did not load', async () => {
    const tray = twoDishes();
    const answer = new Subject<CartResponse>();
    tray.api.getCart.mockReturnValue(answer);
    const app = await openTray({ tray });
    expect(app.text()).toContain('Loading your tray');

    answer.error(lostAnswer);
    await app.settle();
    expect(app.text()).toContain('We couldn’t load your tray');
    expect(app.text()).toContain('Check your connection and try again.');

    tray.api.getCart.mockReturnValue(of(tray.cart()));
    await app.press('Try again');
    expect(app.button(SEND)).toBeDefined();
  });

  it('never says "cart"', async () => {
    const tray = twoDishes();
    const app = await openTray({ tray });
    expect(app.text(document.body)).not.toMatch(/\bcart\b/i);

    for (const code of [AppErrorCode.CartItemNotFound, AppErrorCode.CartNotActive, AppErrorCode.CartExpired] as const) {
      tray.api.updateCartItemQuantity.mockReturnValueOnce(throwError(() => failure(409, code, 'Your cart is gone')));
      tray.api.removeCartItem.mockReturnValueOnce(throwError(() => failure(409, code, 'Your cart is gone')));
      const again = await openTray({ tray });
      await again.press('Add one more Mixed Grill Plate');
      expect(again.text(document.body)).not.toMatch(/\bcart\b/i);
      expect(again.text()).not.toContain('A raw backend sentence.');
    }
  });

  it('brings a guest and a new customer back here after signing in and signing up', async () => {
    const guest = await openApp('/cart', { tray: twoDishes() });
    expect(guest.signIn).toHaveBeenCalledWith('/cart');

    const missing = throwError(() => failure(404, AppErrorCode.ProfileNotCreated));
    const newcomer = await openTray({ profile: missing });
    expect(newcomer.url()).toBe('/onboarding?returnUrl=%2Fcart');
  });
});

describe('changing the dishes', () => {
  it('changes a dish by one, and takes it off at one', async () => {
    const app = await openTray();

    await app.press('Take off one Mixed Grill Plate');
    expect(app.tray.quantityOf(plate.id)).toBe(1);
    await app.press('Take Mixed Grill Plate off your tray');
    expect(app.tray.api.removeCartItem).toHaveBeenCalledWith({ productId: plate.id });
    expect(lines(app)).toHaveLength(1);
  });

  it('counts every one of several quick taps', async () => {
    const app = await openTray();

    app.button('Add one more Mixed Grill Plate')?.click();
    app.button('Add one more Mixed Grill Plate')?.click();
    await app.settle();
    await app.settle();

    expect(app.tray.quantityOf(plate.id)).toBe(4);
  });

  it('does not send, and shows no amount, while a change is under way', async () => {
    const tray = twoDishes();
    const answer = new Subject<CartResponse>();
    tray.api.updateCartItemQuantity.mockReturnValueOnce(answer);
    const app = await openTray({ tray });

    await app.press('Add one more Mixed Grill Plate');
    const send = Array.from(app.host.querySelectorAll('button')).find((b) => app.text(b).startsWith('Send to the kitchen'));
    expect(app.text(send)).not.toContain('EGP');
    send?.click();
    await app.settle();
    expect(app.checkout).not.toHaveBeenCalled();

    tray.holds(7, plate.id, 3).total = 650;
    answer.next(tray.cart());
    answer.complete();
    await app.settle();
    // It does not go by itself: the customer never saw this amount.
    expect(app.checkout).not.toHaveBeenCalled();
    await app.press('Send to the kitchen EGP 650');
    expect(app.checkout).toHaveBeenCalledTimes(1);
  });

  it('does not send while the first of two overlapping changes is still under way', async () => {
    const tray = twoDishes();
    const first = new Subject<CartResponse>();
    tray.api.updateCartItemQuantity.mockReturnValueOnce(first);
    const app = await openTray({ tray });

    app.button('Add one more Mixed Grill Plate')?.click();
    app.button('Take Chicken Shawarma off your tray')?.click();
    await app.settle();
    expect(app.button(SEND)).toBeUndefined();

    first.next(tray.holds(7, plate.id, 3).cart());
    first.complete();
    await app.settle();
    expect(lines(app)).toHaveLength(1);
    expect(app.button(SEND)).toBeDefined();
  });

  it('does not send an amount that may be old: a change whose answer got lost asks for the tray again', async () => {
    const tray = twoDishes();
    const app = await openTray({ tray });
    tray.api.updateCartItemQuantity.mockReturnValueOnce(throwError(() => lostAnswer));
    tray.api.getCart.mockReturnValue(throwError(() => lostAnswer));

    await app.press('Add one more Mixed Grill Plate');
    expect(app.button(SEND)).toBeUndefined();
    expect(app.text()).toContain('We couldn’t change your tray');

    tray.holds(7, plate.id, 3).total = 650;
    tray.api.getCart.mockReturnValue(of(tray.cart()));
    await app.press('Try again');
    expect(app.button('Send to the kitchen EGP 650')).toBeDefined();
  });

  it('keeps the keyboard on the tray when a dish leaves it, also when it was the last', async () => {
    const app = await openTray();

    app.button('Take Chicken Shawarma off your tray')?.focus();
    await app.press('Take Chicken Shawarma off your tray');
    expect(app.host.querySelector('tal-ticket')?.contains(document.activeElement)).toBe(true);

    await app.press('Take off one Mixed Grill Plate');
    app.button('Take Mixed Grill Plate off your tray')?.focus();
    await app.press('Take Mixed Grill Plate off your tray');
    expect(app.text()).toContain('Your tray is empty');
    expect(document.activeElement).not.toBe(document.body);
  });

  it('says that the tray was open too long, when it is gone', async () => {
    const tray = twoDishes();
    const app = await openTray({ tray });
    tray.api.updateCartItemQuantity.mockReturnValueOnce(throwError(() => failure(409, AppErrorCode.CartExpired)));
    tray.empty();

    await app.press('Add one more Mixed Grill Plate');

    expect(app.text()).toContain('Your tray was open too long');
    expect(app.text()).toContain('Your tray is empty');
  });
});

describe('29: the first address', () => {
  const fill = async (app: App): Promise<void> => {
    await app.press('Add your address');
    await app.until(() => app.sheet());
    await app.write('Street', ' 26 July Street ');
    await app.write('Building', '14');
    await app.write('Floor', '3');
    await app.write('City', 'Cairo');
  };
  const newDoor = { street: '26 July Street', buildingNumber: '14', floor: '3', city: 'Cairo', makeDefault: true };

  it('replaces sending with "Where’s your door?", saves it as the default and delivers there', async () => {
    const app = await openTray({ customer: noAddress() });
    expect(app.button(SEND)).toBeUndefined();

    await fill(app);
    expect(app.text(app.sheet())).toContain('Where’s your door?');
    expect(app.text(app.sheet())).toContain('So your agent can call you.');
    await app.press('Save and deliver here');
    await app.until(() => !app.sheet());

    expect(app.addresses.addAddress.mock.calls).toEqual([[{ addAddressRequest: newDoor }]]);
    expect(app.customer.updateProfile).not.toHaveBeenCalled();
    expect(app.text()).toContain('14, 26 July Street');
    await app.press(SEND);
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 90 }]);
  });

  it('saves a changed phone first, with the name and the age it already has', async () => {
    const app = await openTray({ customer: noAddress() });
    await fill(app);
    const phone = app.sheet()?.querySelector<HTMLInputElement>('input[type="tel"]');
    expect(phone?.value).toBe('+20 100 555 0142');

    await app.write('Phone (optional)', '+20 111 000 0000');
    await app.press('Save and deliver here');
    await app.until(() => !app.sheet());

    expect(app.customer.updateProfile.mock.calls).toEqual([
      [{ updateProfileRequest: { fullName: mona.fullName, age: mona.age, phoneNumber: '+20 111 000 0000' } }],
    ]);
    expect(app.customer.updateProfile.mock.invocationCallOrder[0]).toBeLessThan(
      app.addresses.addAddress.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it('saves no address while the phone was refused, and keeps what was written', async () => {
    const app = await openTray({ customer: noAddress() });
    await fill(app);
    app.customer.updateProfile.mockReturnValueOnce(throwError(() => failure(400, AppErrorCode.InvalidCustomerProfile)));

    await app.write('Phone (optional)', 'hello');
    await app.press('Save and deliver here');

    expect(app.addresses.addAddress).not.toHaveBeenCalled();
    expect(app.text(app.sheet())).toContain('phone');
    expect(app.sheet()?.querySelector<HTMLInputElement>('input')?.value.trim()).toBe('26 July Street');
  });

  it('never saves the same door twice: an answer that got lost is looked up before a second try', async () => {
    const customer = noAddress();
    const app = await openTray({ customer });
    await fill(app);
    app.addresses.addAddress.mockImplementationOnce(({ addAddressRequest }) => {
      customer.save(addAddressRequest);
      return throwError(() => lostAnswer);
    });

    await app.press('Save and deliver here');
    if (app.sheet()) await app.press('Save and deliver here');
    await app.until(() => !app.sheet());

    expect(app.addresses.addAddress).toHaveBeenCalledTimes(1);
    expect(app.server.profile.addresses).toHaveLength(1);
    await app.press(SEND);
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 90 }]);
  });

  it('does not save again while it cannot look: the second try reads first', async () => {
    const customer = noAddress();
    const app = await openTray({ customer });
    await fill(app);
    app.addresses.addAddress.mockImplementationOnce(({ addAddressRequest }) => {
      customer.save(addAddressRequest);
      return throwError(() => lostAnswer);
    });
    app.customer.getProfile.mockReturnValue(throwError(() => lostAnswer));

    await app.press('Save and deliver here');
    await app.press('Save and deliver here');
    expect(app.sheet()).not.toBeNull();
    expect(app.addresses.addAddress).toHaveBeenCalledTimes(1);

    app.customer.getProfile.mockImplementation(() => of(customer.profile));
    await app.press('Save and deliver here');
    await app.until(() => !app.sheet());
    expect(app.addresses.addAddress).toHaveBeenCalledTimes(1);
  });

  it('is saved even when the profile cannot be read right after', async () => {
    const app = await openTray({ customer: noAddress() });
    await fill(app);
    app.customer.getProfile.mockReturnValue(throwError(() => lostAnswer));

    await app.press('Save and deliver here');
    await app.until(() => !app.sheet());

    expect(app.button(SEND)).toBeDefined();
    expect(app.addresses.addAddress).toHaveBeenCalledTimes(1);
  });

  it('asks for what is missing, and saves nothing until it is there', async () => {
    const app = await openTray({ customer: noAddress() });
    await app.press('Add your address');
    await app.until(() => app.sheet());
    expect(app.sheet()?.querySelector('[aria-invalid="true"]')).toBeNull();

    await app.press('Save and deliver here');

    expect(app.sheet()?.querySelectorAll('[aria-invalid="true"]')).toHaveLength(3);
    expect(document.activeElement).toBe(app.sheet()?.querySelector('[aria-invalid="true"]'));
    expect(app.addresses.addAddress).not.toHaveBeenCalled();
  });

  it('is not asked for while nobody knows whether there is one', async () => {
    const app = await openApp('/restaurants/7', {
      signedIn: true,
      tray: twoDishes(),
      width: 1280,
      profile: throwError(() => lostAnswer),
    });
    await app.until(() => app.text(app.column()).includes('We couldn’t load your address'));
    expect(app.button('Add your address')).toBeUndefined();
    expect(app.button(SEND)).toBeUndefined();

    app.customer.getProfile.mockReturnValue(of(mona));
    await app.press('Try again');
    expect(app.button(SEND)).toBeDefined();
  });

  it('is only asked for in the tray: the header has nothing to change yet', async () => {
    const app = await openApp('/restaurants', { signedIn: true, kitchens: [cairoGrill], customer: noAddress(), wide: true });
    expect(app.text(app.host.querySelector('header'))).not.toContain('Deliver to');
  });
});

describe('30: another address, this time', () => {
  it('changes this order only, and the default stays', async () => {
    const app = await openTray();
    await app.press('Change the address');
    await app.until(() => app.sheet());
    expect(app.text(app.sheet())).toContain('Where to, this time?');
    expect(app.text(app.sheet())).toContain('Only for this order. Your default stays the same.');
    expect(app.sheet()?.querySelectorAll('input[type="radio"]')).toHaveLength(2);

    await choose(app, '7, Brazil Street');
    await app.press('Deliver here');
    await app.until(() => !app.sheet());
    expect(app.text(app.host.querySelector('tal-ticket'))).toContain('7, Brazil Street');

    await app.press(SEND);
    await app.until(() => app.url().startsWith('/orders/'));
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 1 }]);
    expect(app.addresses.setDefaultAddress).not.toHaveBeenCalled();

    app.tray.holds(7, plate.id, 1);
    await app.goTo('/cart');
    expect(app.text(app.host.querySelector('tal-ticket'))).toContain('14, 26 July Street');
  });

  it('delivers to the first saved address when none is the default, also without a floor', async () => {
    const door = { id: 5, street: 'Tahrir Street', buildingNumber: '9', floor: null, city: 'Giza', isDefault: false };
    const app = await openTray({ customer: new ProfileServer({ ...mona, addresses: [door] }) });

    expect(app.text()).toContain('9, Tahrir Street');
    expect(app.text()).not.toContain('Floor');
    await app.press(SEND);
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 5 }]);
  });

  it('cannot change any more while the order is on its way', async () => {
    const app = await openTray({ checkout: () => NEVER });
    await app.press(SEND);

    app.button('Change the address')?.click();
    await app.settle();
    await app.settle();

    expect(app.sheet()).toBeNull();
  });

  it('changes nothing when it is closed without an answer', async () => {
    const app = await openTray();
    await app.press('Change the address');
    await app.until(() => app.sheet());
    await choose(app, '7, Brazil Street');

    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    await app.until(() => !app.sheet());

    expect(app.text(app.host.querySelector('tal-ticket'))).toContain('14, 26 July Street');
  });

  it('can be a new one, which does not become the default', async () => {
    const app = await openTray();
    await app.press('Change the address');
    await app.until(() => app.sheet());
    await app.press('Add an address');
    await app.write('Street', 'Tahrir Street');
    await app.write('Building', '9');
    await app.write('City', 'Giza');
    await app.press('Save and deliver here');
    await app.until(() => !app.sheet());

    expect(app.addresses.addAddress.mock.calls).toEqual([
      [{ addAddressRequest: { street: 'Tahrir Street', buildingNumber: '9', floor: null, city: 'Giza', makeDefault: false } }],
    ]);
    await app.press(SEND);
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 92 }]);
  });

  it('follows a new default, also after the old one was chosen here by hand', async () => {
    const app = await openTray();
    await app.press('Change the address');
    await app.until(() => app.sheet());
    await choose(app, '14, 26 July Street');
    await app.press('Deliver here');
    await app.until(() => !app.sheet());

    await app.goTo('/profile');
    await app.press('Make it the default 7, Brazil Street');
    await app.goTo('/cart');
    expect(app.text(app.host.querySelector('tal-ticket'))).toContain('7, Brazil Street');
  });

  it('is the same choice behind "Deliver to" in the market', async () => {
    const app = await openApp('/restaurants', { signedIn: true, kitchens: [cairoGrill], tray: twoDishes() });
    const door = Array.from(app.host.querySelectorAll<HTMLButtonElement>('header button')).find((b) =>
      app.text(b).startsWith('Deliver to'),
    );
    door?.click();
    await app.until(() => app.sheet());
    await choose(app, '7, Brazil Street');
    await app.press('Deliver here');
    await app.until(() => !app.sheet());
    expect(app.text(app.host.querySelector('header'))).toContain('7, Brazil Street');

    await app.goTo('/cart');
    await app.press(SEND);
    expect(deliveredTo(app)).toEqual([{ deliveryAddressId: 1 }]);
  });

  it('is forgotten when somebody else signs in', async () => {
    const app = await openApp('/restaurants', { signedIn: true, wide: true, kitchens: [cairoGrill] });
    app.host.querySelector<HTMLButtonElement>('header button[aria-haspopup="dialog"]')?.click();
    await app.until(() => app.sheet());
    await choose(app, '7, Brazil Street');
    await app.press('Deliver here');
    await app.until(() => app.text(app.host.querySelector('header')).includes('7, Brazil Street'));

    await app.signInAs('customer-2');

    // The same numbers in another account: only the choice may be missing.
    expect(app.text(app.host.querySelector('header'))).toContain('14, 26 July Street');
  });
});

describe('31: a dish that ran out', () => {
  it('blocks sending until it is taken off', async () => {
    const app = await openTray({ tray: withTawook() });

    expect(app.text(lineOf(app, tawook.name))).toContain('Ran out');
    expect(app.text()).toContain('Changes when you take it off');
    expect(app.button(SEND)).toBeUndefined();
    const blocked = app.button('Take off Shish Tawook & Rice to go on');
    blocked?.click();
    await app.settle();
    expect(app.checkout).not.toHaveBeenCalled();

    await app.press('Take it off: Shish Tawook & Rice');
    expect(lines(app)).toHaveLength(2);
    expect(app.text()).toContain('Cash, at your door');
    await app.press(SEND);
    expect(app.checkout).toHaveBeenCalledTimes(1);
  });

  it('handles several of them, and one that is not on the menu at all, the same way', async () => {
    const app = await openTray({ tray: withTawook().holds(7, 555, 1) });

    expect(app.text(lineOf(app, 'Dish 555'))).toContain('Not on the menu');
    expect(app.button('Take off 2 dishes to go on')).toBeDefined();
    expect(app.text()).toContain('Changes when you take them off');
    await app.press('Take it off: Dish 555');
    expect(app.button('Take off Shish Tawook & Rice to go on')).toBeDefined();
    await app.press('Take it off: Shish Tawook & Rice');
    expect(app.button(SEND)).toBeDefined();
  });

  it('looks the same when only the server knew: a 422 names it, whatever the menu says', async () => {
    const refusal = {
      ...failure(422, AppErrorCode.Unknown),
      rawError: {
        status: 'Unavailable',
        unavailableItems: [{ productId: shawarma.id, productName: shawarma.name, reason: 'Unavailable' }],
      },
    };
    const app = await openTray({ checkout: () => throwError(() => refusal) });

    await app.press(SEND);

    expect(app.url()).toBe('/cart');
    expect(app.catalog.getRestaurantMenu).toHaveBeenCalledTimes(2);
    expect(app.text(lineOf(app, shawarma.name))).toContain('Ran out');
    expect(app.button('Take off Chicken Shawarma to go on')).toBeDefined();
    expect(app.text()).toContain('Nothing was sent');
    expect(app.text()).not.toContain('We don’t know if it was sent');

    await app.press('Take it off: Chicken Shawarma');
    expect(app.button(SEND)).toBeDefined();
  });

  it('forgets that refusal with the dish: added again, it is a new one', async () => {
    const refusal = { ...failure(422, AppErrorCode.Unknown), rawError: { unavailableItems: [{ productId: shawarma.id }] } };
    const app = await openApp('/restaurants/7', {
      signedIn: true,
      tray: twoDishes(),
      width: 1280,
      checkout: () => throwError(() => refusal),
    });
    await app.until(() => app.button(SEND));
    await app.press(SEND);
    await app.press('Take it off: Chicken Shawarma');
    await app.press('Add Chicken Shawarma to your tray');

    expect(app.text(app.column())).not.toContain('Ran out');
    expect(app.button(SEND)).toBeDefined();
  });

  it('asks for the menu again when one more of a dish is refused', async () => {
    const app = await openTray();
    app.tray.api.updateCartItemQuantity.mockReturnValueOnce(throwError(() => failure(422, AppErrorCode.ProductUnavailable)));
    app.catalog.getRestaurantMenu.mockReturnValue(
      of({ ...openMenu, products: openMenu.products.map((dish) => (dish.id === shawarma.id ? { ...dish, isAvailable: false } : dish)) }),
    );

    await app.press('Add one more Chicken Shawarma');

    expect(app.button('Take off Chicken Shawarma to go on')).toBeDefined();
  });
});

describe('32: a kitchen that closed', () => {
  const blockedWords = (app: App): string[] =>
    Array.from(app.host.querySelectorAll('button')).map((b) => app.text(b)).filter((words) => /^(Opens|Closed)/.test(words));

  it('blocks sending, says when it opens and keeps the tray', async () => {
    const app = await openTray({ menu: of(closedMenu) });

    expect(app.text()).toContain('Cairo Grill has closed');
    expect(app.text()).toContain('Your tray will be here when it opens.');
    expect(blockedWords(app)).toEqual(['Opens at 10:00 AM']);
    expect(app.button(SEND)).toBeUndefined();
    expect(lines(app)).toHaveLength(2);
    expect(app.button('Add one more Mixed Grill Plate')?.disabled).toBe(true);

    await app.press('Take off one Mixed Grill Plate');
    expect(app.tray.quantityOf(plate.id)).toBe(1);
  });

  it('gives a paused kitchen no time anywhere', async () => {
    const app = await openTray({ menu: of(pausedMenu) });

    expect(app.text()).toContain('Cairo Grill is closed for now');
    expect(app.text()).not.toContain('has closed');
    expect(blockedWords(app)).toEqual(['Closed for now']);
    expect(app.text()).not.toMatch(/\d{1,2}:\d{2}/);
    expect(lines(app)).toHaveLength(2);
  });

  it.each([
    [AppErrorCode.RestaurantClosed, 'Cairo Grill has closed', 'Opens at 10:00 AM'],
    [AppErrorCode.RestaurantInactive, 'Cairo Grill is closed for now', 'Closed for now'],
  ])('looks the same when only the server knew (%s)', async (code, heading, words) => {
    const app = await openTray({ checkout: () => throwError(() => failure(422, code)) });

    await app.press(SEND);

    expect(app.text()).toContain(heading);
    expect(blockedWords(app)).toEqual([words]);
    expect(lines(app)).toHaveLength(2);
    expect(app.catalog.getRestaurantMenu).toHaveBeenCalledTimes(2);
  });

  it('does not guess when the menu did not load: no photos, and the server decides', async () => {
    const app = await openTray({ menu: throwError(() => lostAnswer) });

    expect(app.text()).not.toContain('Ran out');
    expect(app.text()).not.toContain('has closed');
    expect(app.host.querySelector('tal-ticket img')).toBeNull();
    await app.press(SEND);
    expect(app.checkout).toHaveBeenCalledTimes(1);
  });
});

describe('33: two kitchens, one question', () => {
  it('does not close the next kitchen because the one before had closed', async () => {
    const app = await openPizza({ width: 1280, checkout: () => throwError(() => failure(422, AppErrorCode.RestaurantClosed)) });
    await app.goTo('/restaurants');
    await app.goTo('/restaurants/8');
    await app.until(() => app.button(SEND));
    await app.press(SEND);
    expect(app.text(app.column())).toContain('Cairo Grill has closed');

    await app.press('Add Margherita Pizza to your tray');
    await app.until(() => app.sheet());
    await app.press('Start a Nile Pizza tray');

    await app.until(() => app.button(SEND));
    expect(app.text(app.column())).not.toContain('has closed');
  });

  const pizza = { ...plate, id: 201, name: 'Margherita Pizza', imageUrl: 'https://api.example.test/pizza.webp' };
  const pizzaMenu: MenuResponse = { ...openMenu, restaurantId: 8, restaurantName: 'Nile Pizza', products: [pizza] };
  const openPizza = async (options: AppOptions = {}): Promise<App> => {
    const app = await openApp('/restaurants/8', { signedIn: true, tray: twoDishes(), menu: of(pizzaMenu), ...options });
    app.catalog.getRestaurantMenu.mockImplementation(({ restaurantId }: { restaurantId: number }) =>
      of(restaurantId === 8 ? pizzaMenu : openMenu),
    );
    return app;
  };
  const add = async (app: App): Promise<void> => {
    await app.press('Add Margherita Pizza to your tray');
    await app.until(() => app.sheet());
  };

  it('asks first, with the names and the photos of both', async () => {
    const app = await openPizza();
    await add(app);

    const question = app.text(app.sheet());
    expect(question).toContain('Start a new tray?');
    expect(question).toContain(
      'You have 3 dishes from Cairo Grill. A tray holds one kitchen, so adding Margherita Pizza empties it.',
    );
    await app.until(() => app.sheet()?.querySelectorAll('img').length === 2);
    expect(Array.from(app.sheet()?.querySelectorAll('img') ?? []).map((img) => img.getAttribute('src'))).toEqual([
      plate.imageUrl,
      pizza.imageUrl,
    ]);
    expect(app.tray.api.clearCart).not.toHaveBeenCalled();
    // Names and photos are for the eyes only.
    expect(app.tray.adds).toEqual([{ restaurantId: 8, productId: 201, quantity: 1 }]);
  });

  it.each(['Keep', 'Escape', 'outside'])('changes nothing after %s', async (way) => {
    const app = await openPizza();
    await add(app);

    if (way === 'Keep') await app.press('Keep my Cairo Grill tray');
    if (way === 'Escape') document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, bubbles: true }));
    if (way === 'outside') document.querySelector<HTMLElement>('.cdk-overlay-backdrop')?.click();
    await app.until(() => !app.sheet());

    expect(app.tray.api.clearCart).not.toHaveBeenCalled();
    expect(app.tray.adds).toHaveLength(1);
    expect(app.tray.quantityOf(plate.id)).toBe(2);
  });

  it('starts the new tray when the customer says so', async () => {
    const app = await openPizza();
    await add(app);
    await app.press('Start a Nile Pizza tray');
    await app.until(() => !app.sheet());

    expect(app.tray.api.clearCart).toHaveBeenCalledTimes(1);
    expect(app.tray.quantityOf(plate.id)).toBe(0);
    expect(app.tray.quantityOf(201)).toBe(1);
  });

  it('asks the same about the dish a guest chose before signing in', async () => {
    const before = await openPizza({ signedIn: false });
    await before.press('Add Margherita Pizza to your tray');

    const back = await openApp('/restaurants/8', { signedIn: true, tray: twoDishes(), menu: of(pizzaMenu) });
    await back.until(() => back.sheet());

    expect(back.text(back.sheet())).toContain('You have 3 dishes from Cairo Grill.');
    expect(back.text(back.sheet())).toContain('adding Margherita Pizza empties it');
    await back.press('Keep my Cairo Grill tray');
    expect(back.tray.api.clearCart).not.toHaveBeenCalled();
  });
});

describe('34: never twice', () => {
  const unknown = 'We don’t know if it was sent';
  const sendButtons = (app: App): Element[] =>
    Array.from(app.host.querySelectorAll('button')).filter((b) => /^(Send|Sending)/.test(app.text(b)));

  it.each([
    ['no answer', lostAnswer],
    ['a server error', failure(500, AppErrorCode.Unknown)],
    ['a gateway error', failure(504, AppErrorCode.Unknown)],
    ['an answer nobody can read', new Error('Unexpected token')],
  ])('says so after %s, offers the orders and takes the button away', async (_name, error) => {
    const app = await openTray({ checkout: () => throwError(() => error) });

    app.button(SEND)?.focus();
    await app.press(SEND);

    expect(app.text()).toContain(unknown);
    expect(app.text()).toContain('Look in your orders before you send it again.');
    expect(sendButtons(app)).toEqual([]);
    expect(app.checkout).toHaveBeenCalledTimes(1);
    expect(linkTo(app, 'See your orders')).toBe('/orders');
    expect(app.text(document.activeElement)).toBe(unknown);
  });

  it('still does not know after a reload, or after leaving and coming back', async () => {
    const tray = twoDishes();
    const app = await openTray({ tray, checkout: () => throwError(() => lostAnswer) });
    await app.press(SEND);

    await app.goTo('/restaurants');
    await app.goTo('/cart');
    expect(app.text()).toContain(unknown);
    expect(sendButtons(app)).toEqual([]);

    const reloaded = await openTray({ tray });
    expect(reloaded.text()).toContain(unknown);
    expect(sendButtons(reloaded)).toEqual([]);
  });

  it('still does not know in a new tab, after the old one was closed', async () => {
    const tray = twoDishes();
    const app = await openTray({ tray, checkout: () => throwError(() => lostAnswer) });
    await app.press(SEND);

    sessionStorage.clear();
    const opened = await openTray({ tray });
    expect(opened.text()).toContain(unknown);
    expect(sendButtons(opened)).toEqual([]);
  });

  it('takes the button away in a tab that was already open', async () => {
    const app = await openTray();
    expect(app.button(SEND)).toBeDefined();

    localStorage.setItem('talabat.unansweredOrder.12', String(Date.now()));
    window.dispatchEvent(new StorageEvent('storage', { key: 'talabat.unansweredOrder.12' }));

    await app.until(() => app.text().includes(unknown));
    expect(sendButtons(app)).toEqual([]);
  });

  it('does not know either when the page was loaded again in the middle of sending', async () => {
    const tray = twoDishes();
    const app = await openTray({ tray, checkout: () => NEVER });
    await app.press(SEND);
    expect(app.text()).toContain('Sending to the kitchen');

    const reloaded = await openTray({ tray });
    expect(reloaded.text()).toContain(unknown);
    expect(sendButtons(reloaded)).toEqual([]);
  });

  it('lets the customer send again after they looked in their orders', async () => {
    const app = await openTray({ checkout: () => throwError(() => lostAnswer) });
    await app.press(SEND);

    later(31_000);
    await app.goTo('/orders');
    await app.goTo('/cart');

    expect(app.text()).not.toContain(unknown);
    expect(app.button(SEND)).toBeDefined();
  });

  it('does not take a full tray for an answer while the server may still be working on the order', async () => {
    const app = await openTray({ checkout: () => throwError(() => lostAnswer) });
    later(0); // The clock stands still, so what is left is exact.
    await app.press(SEND);

    later(29_900);
    // 100 ms are left of the 30 seconds in which the server may still be working.
    const timeIsUp = holdTimers(100);
    await app.goTo('/orders');
    await app.goTo('/cart');
    await app.until(() => timeIsUp.length > 0);
    expect(app.text()).toContain(unknown);
    expect(sendButtons(app)).toEqual([]);

    // The look counts: when the time is up the tray is read once more, and that settles it.
    timeIsUp.at(-1)?.();
    await app.until(() => app.button(SEND));
    expect(app.text()).not.toContain(unknown);
  });

  it('keeps the question of one customer while another one sends', async () => {
    const app = await openApp('/restaurants', { signedIn: true, tray: twoDishes(), checkout: () => throwError(() => lostAnswer) });
    await app.goTo('/cart');
    await app.press(SEND);

    app.server.profile = { ...mona, id: 13 };
    await app.signInAs('customer-2');
    await app.goTo('/restaurants');
    await app.goTo('/cart');
    app.checkout.mockReturnValue(throwError(() => failure(409, AppErrorCode.ConcurrencyConflict)));
    await app.press(SEND);
    expect(app.text()).toContain('Nothing was sent');

    app.server.profile = mona;
    await app.signInAs('customer-1');
    await app.goTo('/restaurants');
    await app.goTo('/cart');
    expect(app.text()).toContain(unknown);
  });

  it('shows the order in the list as soon as it is known to have arrived', async () => {
    const tray = twoDishes();
    const summary: OrderSummaryDto = { ...sentOrder, itemCount: 3 };
    const app = await openTray({
      tray,
      // The list is read before the order is there, and the tray is found empty after it.
      history: () => (localStorage.length === 0 ? [summary] : []),
      checkout: () => {
        tray.empty();
        return throwError(() => lostAnswer);
      },
    });
    await app.press(SEND);
    await app.goTo('/orders');

    await app.until(() => app.text(app.host.querySelector('main')).includes('Cairo Grill'));
  });

  it('shows an empty tray after that look when the order had arrived', async () => {
    const tray = twoDishes();
    const app = await openTray({
      tray,
      checkout: () => {
        tray.empty();
        return throwError(() => lostAnswer);
      },
    });
    await app.press(SEND);
    await app.goTo('/orders');
    await app.goTo('/cart');

    expect(app.text()).toContain('Your tray is empty');
  });

  it('forgets the address chosen for that order when it had arrived', async () => {
    const tray = twoDishes();
    const app = await openTray({
      tray,
      checkout: () => {
        tray.empty();
        return throwError(() => lostAnswer);
      },
    });
    await app.press('Change the address');
    await app.until(() => app.sheet());
    await choose(app, '7, Brazil Street');
    await app.press('Deliver here');
    await app.until(() => !app.sheet());
    await app.press(SEND);
    await app.goTo('/orders');
    await app.goTo('/restaurants');

    expect(app.text(app.host.querySelector('header'))).toContain('14, 26 July Street');
  });

  it('does not hold up the next customer while an order of the one before has no answer yet', async () => {
    const app = await openTray({ checkout: () => NEVER });
    await app.press(SEND);

    app.server.profile = { ...mona, id: 13 };
    await app.signInAs('customer-2');
    await app.goTo('/restaurants');
    await app.goTo('/cart');

    expect(app.text()).not.toContain('Sending to the kitchen');
    expect(app.button(SEND)).toBeDefined();
  });

  it('belongs to one customer: another one in the same browser is not asked', async () => {
    const app = await openApp('/restaurants', { signedIn: true, tray: twoDishes(), checkout: () => throwError(() => lostAnswer) });
    await app.goTo('/cart');
    await app.press(SEND);

    app.server.profile = { ...mona, id: 13 };
    await app.signInAs('customer-2');
    await app.goTo('/restaurants');
    await app.goTo('/cart');

    expect(app.text()).not.toContain(unknown);
  });

  it.each([
    ['a refusal', failure(409, AppErrorCode.ConcurrencyConflict)],
    ['a code nobody knows', failure(400, AppErrorCode.Unknown)],
    ['an ended session', failure(401, AppErrorCode.Unknown)],
    ['a 422 without a list', failure(422, AppErrorCode.Unknown)],
    ['a 422 with a list nobody can read', { ...failure(422, AppErrorCode.Unknown), rawError: { unavailableItems: [{ productId: '1' }] } }],
  ])('knows that nothing was sent after %s, and lets the customer try again', async (_name, error) => {
    const app = await openTray({ checkout: () => throwError(() => error) });

    await app.press(SEND);

    expect(app.text()).toContain('Nothing was sent');
    expect(app.text()).not.toContain(unknown);
    expect(app.text()).not.toContain('A raw backend sentence.');
    expect(app.button(SEND)).toBeDefined();
    expect(app.checkout).toHaveBeenCalledTimes(1);
  });

  it('sends once after two quick taps', async () => {
    const answer = new Subject<unknown>();
    const app = await openTray({ checkout: () => answer });

    const send = app.button(SEND);
    send?.click();
    send?.click();
    await app.settle();
    sendButtons(app).forEach((button) => (button as HTMLButtonElement).click());
    await app.settle();

    expect(app.checkout).toHaveBeenCalledTimes(1);
  });

  it('is one sending for the column and the page together', async () => {
    const app = await openApp('/restaurants/7', { signedIn: true, tray: twoDishes(), width: 1280, checkout: () => NEVER });
    await app.until(() => app.button(SEND));
    await app.press(SEND);

    await app.goTo('/cart');
    expect(app.text()).toContain('Sending to the kitchen');
    sendButtons(app).forEach((button) => (button as HTMLButtonElement).click());
    await app.settle();

    expect(app.checkout).toHaveBeenCalledTimes(1);
  });

  it('changes no dish while it is being sent', async () => {
    const app = await openTray({ checkout: () => NEVER });
    await app.press(SEND);

    app.button('Add one more Mixed Grill Plate')?.click();
    await app.settle();

    expect(app.tray.api.updateCartItemQuantity).not.toHaveBeenCalled();
  });

  it('does not take somebody to an order who signed out in the meantime', async () => {
    const answer = new Subject<unknown>();
    const app = await openApp('/restaurants/7', { signedIn: true, tray: twoDishes(), width: 1280, checkout: () => answer });
    await app.until(() => app.button(SEND));
    await app.press(SEND);
    await app.signInAs('customer-2');

    answer.next({ orderId: sentOrder.id });
    answer.complete();
    await app.settle();

    expect(app.url()).toBe('/restaurants/7');
  });
});

describe('35: the tray as a column', () => {
  const inMarket = (options: AppOptions = {}): Promise<App> =>
    openApp('/restaurants', { signedIn: true, kitchens: [cairoGrill, nilePizza], tray: twoDishes(), width: 1280, ...options });
  const inKitchen = (options: AppOptions = {}): Promise<App> =>
    openApp('/restaurants/7', { signedIn: true, tray: twoDishes(), width: 1280, ...options });

  it('stands on a kitchen page from 1280px, and not below', async () => {
    const app = await inKitchen();
    await app.until(() => app.button(SEND));
    const column = app.column();
    expect(column && lines(app, column)).toHaveLength(2);
    expect(app.trayBar()).toBeUndefined();
    expect(app.trayLink()).toBeNull();

    await app.resizeTo(1279);
    expect(app.column()).toBeNull();
    expect(app.trayBar()).toBeDefined();
    expect(app.trayLink()).not.toBeNull();
  });

  it('is there on a kitchen page also when it is empty, and for a guest', async () => {
    const empty = await inKitchen({ tray: new TrayServer() });
    await empty.until(() => empty.text(empty.column()).includes('Your tray is empty'));

    const guest = await inKitchen({ signedIn: false });
    await guest.until(() => guest.text(guest.column()).includes('Your tray is empty'));
    expect(guest.button(SEND)).toBeUndefined();
  });

  it('is in the market only while it holds a dish', async () => {
    const empty = await inMarket({ tray: new TrayServer() });
    expect(empty.column()).toBeNull();
    expect(empty.trayLink()).not.toBeNull();

    const app = await inMarket();
    await app.until(() => app.button(SEND));
    await app.press('Take Chicken Shawarma off your tray');
    await app.press('Take off one Mixed Grill Plate');
    app.button('Take Mixed Grill Plate off your tray')?.focus();
    await app.press('Take Mixed Grill Plate off your tray');

    expect(app.column()).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it.each(['/orders', '/profile', '/cart'])('is not on %s, and the way to the tray stays there', async (path) => {
    const app = await openApp(path, { signedIn: true, tray: twoDishes(), width: 1280 });
    expect(app.column()).toBeNull();
    expect(app.trayLink()).not.toBeNull();
  });

  it('is the same tray: a dish added beside it is on it, and sending works from it', async () => {
    const app = await inKitchen();
    await app.until(() => app.button(SEND));

    const add = app.dish(shawarma.name).querySelector<HTMLButtonElement>('button[aria-label="Add one more Chicken Shawarma"]');
    add?.click();
    await app.settle();
    expect(app.text(lineOf(app, shawarma.name))).toContain('2');

    await app.press(SEND);
    await app.until(() => app.url() === `/orders/${sentOrder.id}`);
    expect(app.checkout).toHaveBeenCalledTimes(1);
  });

  it('reads the menu again for the first dish of the next tray: the one from before may be old', async () => {
    const app = await inKitchen({ tray: new TrayServer().holds(7, plate.id, 1) });
    await app.until(() => app.button(SEND));
    await app.press('Take Mixed Grill Plate off your tray');
    await app.until(() => app.text(app.column()).includes('Your tray is empty'));

    app.catalog.getRestaurantMenu.mockReturnValue(of(closedMenu));
    await app.press('Add Mixed Grill Plate to your tray');
    await app.until(() => app.text(app.column()).includes('Cairo Grill has closed'));
  });

  it('counts a tap on the menu and a tap on the tray as two', async () => {
    const app = await inKitchen();
    await app.until(() => app.button(SEND));

    app.dish(plate.name).querySelector<HTMLButtonElement>('button[aria-label="Add one more Mixed Grill Plate"]')?.click();
    lineOf(app, plate.name).querySelector<HTMLButtonElement>('button[aria-label="Add one more Mixed Grill Plate"]')?.click();
    await app.settle();
    await app.settle();

    expect(app.tray.quantityOf(plate.id)).toBe(4);
  });

  it('has the same rules: closed, ran out, no address and a lost answer', async () => {
    const closed = await inMarket({ menu: of(closedMenu) });
    await closed.until(() => closed.text(closed.column()).includes('Opens at 10:00 AM'));

    const ranOut = await inKitchen({ tray: withTawook() });
    await ranOut.until(() => ranOut.button('Take off Shish Tawook & Rice to go on'));

    const homeless = await inKitchen({ customer: noAddress() });
    await homeless.until(() => homeless.button('Add your address'));

    const lost = await inMarket({ checkout: () => throwError(() => lostAnswer) });
    await lost.until(() => lost.button(SEND));
    await lost.press(SEND);
    expect(lost.text(lost.column())).toContain('We don’t know if it was sent');
  });

  it('keeps its room from the first moment after a reload of the market, so nothing jumps', async () => {
    const tray = twoDishes();
    const app = await inMarket({ tray });
    await app.until(() => app.button(SEND));

    const late = new Subject<CartResponse>();
    tray.api.getCart.mockReturnValueOnce(late);
    const reloaded = await inMarket({ tray });
    expect(reloaded.column()).not.toBeNull();

    late.next(tray.cart());
    late.complete();
    await reloaded.until(() => reloaded.button(SEND));
  });

  it('keeps its room in a new tab too: the tray is older than the tab', async () => {
    const tray = twoDishes();
    const app = await inKitchen({ tray });
    await app.until(() => app.button(SEND));

    sessionStorage.clear();
    tray.api.getCart.mockReturnValueOnce(NEVER);
    const opened = await inMarket({ tray });
    expect(opened.column()).not.toBeNull();
  });

  it('is empty for a customer without a profile, and sends nobody away', async () => {
    const missing: Observable<ProfileResponse> = throwError(() => failure(404, AppErrorCode.ProfileNotCreated));
    const tray = new TrayServer();
    tray.api.getCart.mockReturnValue(throwError(() => failure(404, AppErrorCode.ProfileNotCreated)));
    const app = await inKitchen({ profile: missing, tray });

    await app.until(() => app.text(app.column()).includes('Your tray is empty'));
    expect(TestBed.inject(Router).url).toBe('/restaurants/7');
  });
});

it('keeps the money as the API sends it', () => {
  // The harness says 465 for lines that make 465.50, so a page that adds up fails above.
  const { items, total } = twoDishes().cart();
  expect(items.map(({ lineTotal }) => lineTotal)).toEqual([egp(370), egp(95.5)]);
  expect(total).toEqual(egp(465));
});

it('keeps the reading order of an address when the page runs from right to left', async () => {
  const app = await openTray({ wide: true });

  const written = Array.from(app.host.querySelectorAll('bdi')).map((element) => app.text(element));
  expect(written.filter((words) => words === '14, 26 July Street')).toHaveLength(2);

  await app.press('Change the address');
  await app.until(() => app.sheet());
  expect(Array.from(app.sheet()?.querySelectorAll('bdi') ?? []).map((element) => app.text(element))).toContain('14, 26 July Street');
});
