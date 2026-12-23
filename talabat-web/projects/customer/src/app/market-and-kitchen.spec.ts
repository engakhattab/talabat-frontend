import { BreakpointObserver } from '@angular/cdk/layout';
import { Location } from '@angular/common';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AddCartItemRequest,
  AddressesApiService,
  CartApiService,
  CartResponse,
  CatalogApiService,
  CustomerApiService,
  MenuProductDto,
  MenuResponse,
  ProfileResponse,
  RestaurantOpenState,
  RestaurantSummaryDto,
  UpdateCartItemRequest,
} from '@talabat/api-customer';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { Observable, Subject, of, throwError } from 'rxjs';

import { routes } from './app.routes';
import { CUSTOMER_AUTH_OPTIONS } from './core/auth/customer-auth-options';
import { AppError, AppErrorCode } from './core/errors/app-error';
import { customerRouterFeatures } from './core/router/customer-router-features';

/**
 * The market, a kitchen and the guest's dish (specs/008, tests 21 to 27, and issue #59). The routes, the shell, the
 * pages and the stores are real; only the generated services and the auth store are doubles.
 */
const egp = (amount: number) => ({ amount, currency: 'EGP' });

const plate: MenuProductDto = {
  id: 101,
  name: 'Mixed Grill Plate',
  description: 'Kofta and shish tawook with rice and salad.',
  price: egp(185),
  isAvailable: true,
  imageUrl: 'https://api.example.test/plate.webp',
};
const shawarma: MenuProductDto = {
  id: 102,
  name: 'Chicken Shawarma',
  description: 'Garlic sauce and pickles.',
  price: egp(95.5),
  isAvailable: true,
  imageUrl: null,
};
const tawook: MenuProductDto = {
  id: 103,
  name: 'Shish Tawook & Rice',
  description: 'Charred chicken, grilled tomato.',
  price: egp(160),
  isAvailable: false,
  imageUrl: null,
};

const openMenu: MenuResponse = {
  restaurantId: 7,
  restaurantName: 'Cairo Grill',
  description: 'Charcoal grilled meals and sides.',
  imageUrl: 'https://api.example.test/grill.webp',
  products: [plate, shawarma, tawook],
  isOpen: true,
  opensAt: '10:00:00',
  closesAt: '23:00:00',
  openState: RestaurantOpenState.Open,
};
const closedMenu: MenuResponse = { ...openMenu, isOpen: false, openState: RestaurantOpenState.OutsideOpeningHours };
const pausedMenu: MenuResponse = { ...openMenu, isOpen: false, openState: RestaurantOpenState.ClosedForNow };

const kitchen = (id: number, name: string, openState: RestaurantOpenState): RestaurantSummaryDto => ({
  id,
  name,
  description: `${name} cooks.`,
  imageUrl: `https://api.example.test/${id}.webp`,
  isActive: openState === RestaurantOpenState.Open,
  opensAt: '06:00:00',
  closesAt: '23:59:59.9999999',
  openState,
});

const mona: ProfileResponse = {
  id: 12,
  fullName: 'Mona Abdel Rahman',
  age: 30,
  phoneNumber: null,
  addresses: [
    { id: 1, street: 'Brazil Street', buildingNumber: '7', floor: '5', city: 'Cairo', isDefault: false },
    { id: 2, street: '26 July Street', buildingNumber: '14', floor: '3', city: 'Cairo', isDefault: true },
  ],
};

const failure = (status: number, code: AppErrorCode, title = 'Unprocessable Entity'): AppError => ({
  status,
  code,
  title,
  detail: 'A raw backend sentence.',
  isNetworkError: false,
});

/** The server's side of the tray. It outlives a reload of the app, as the real one does. */
class TrayServer {
  readonly adds: AddCartItemRequest[] = [];
  addFailure: AppError | null = null;
  private restaurantId: number | null = null;
  private readonly quantities = new Map<number, number>();

  constructor(private readonly menu: () => readonly MenuProductDto[] = () => openMenu.products) {}

  holds(restaurantId: number, productId: number, quantity: number): this {
    this.restaurantId = restaurantId;
    this.quantities.set(productId, quantity);
    return this;
  }

  quantityOf(productId: number): number {
    return this.quantities.get(productId) ?? 0;
  }

  readonly api = {
    getCart: vi.fn(() => of(this.cart())),
    clearCart: vi.fn(() => {
      this.quantities.clear();
      this.restaurantId = null;
      return of(null);
    }),
    addCartItem: vi.fn(({ addCartItemRequest }: { addCartItemRequest: AddCartItemRequest }): Observable<CartResponse> => {
      this.adds.push(addCartItemRequest);
      if (this.addFailure) return throwError(() => this.addFailure);
      if (this.restaurantId !== null && this.restaurantId !== addCartItemRequest.restaurantId) {
        return throwError(() => failure(409, AppErrorCode.CrossRestaurantCart));
      }
      const { restaurantId, productId, quantity } = addCartItemRequest;
      this.holds(restaurantId, productId, this.quantityOf(productId) + quantity);
      return of(this.cart());
    }),
    updateCartItemQuantity: vi.fn(
      ({ productId, updateCartItemRequest }: { productId: number; updateCartItemRequest: UpdateCartItemRequest }) => {
        this.quantities.set(productId, updateCartItemRequest.quantity);
        return of(this.cart());
      },
    ),
    removeCartItem: vi.fn(({ productId }: { productId: number }) => {
      this.quantities.delete(productId);
      return of(this.cart());
    }),
  };

  private cart(): CartResponse {
    const items = [...this.quantities].map(([productId, quantity]) => {
      const unitPrice = this.menu().find((dish) => dish.id === productId)?.price ?? egp(10);
      return {
        productId,
        productName: `Dish ${productId}`,
        unitPrice,
        quantity,
        lineTotal: egp(unitPrice.amount * quantity),
      };
    });
    return {
      id: 1,
      customerId: 12,
      restaurantId: this.restaurantId,
      restaurantName: 'Somewhere',
      status: 'Active',
      items,
      // Not the sum of the lines: the page must show what the server says.
      total: egp(items.length > 0 ? 465 : 0),
    };
  }
}

interface AppOptions {
  readonly signedIn?: boolean;
  readonly wide?: boolean;
  readonly kitchens?: readonly RestaurantSummaryDto[];
  readonly menu?: Observable<unknown>;
  readonly profile?: Observable<ProfileResponse>;
  readonly tray?: TrayServer;
}

/** Starts the app at a URL, as a browser does after a full page load. */
async function openApp(url: string, options: AppOptions = {}) {
  TestBed.resetTestingModule();
  const signedIn = signal(options.signedIn ?? false);
  const tray = options.tray ?? new TrayServer();
  const signIn = vi.fn<(returnUrl: string) => Promise<void>>().mockResolvedValue(undefined);
  const catalog = {
    getRestaurants: vi.fn().mockReturnValue(
      of({ items: options.kitchens ?? [], page: 1, pageSize: 50, totalCount: options.kitchens?.length ?? 0 }),
    ),
    getRestaurantMenu: vi.fn().mockReturnValue(options.menu ?? of(openMenu)),
  };
  const customer = {
    getProfile: vi.fn().mockReturnValue(options.profile ?? of(mona)),
    createProfile: vi.fn().mockReturnValue(of(mona)),
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, ...customerRouterFeatures),
      { provide: CatalogApiService, useValue: catalog },
      { provide: CartApiService, useValue: tray.api },
      { provide: CustomerApiService, useValue: customer },
      { provide: AddressesApiService, useValue: {} },
      { provide: AUTH_APP_OPTIONS, useValue: CUSTOMER_AUTH_OPTIONS },
      {
        provide: AuthStore,
        useValue: {
          initialized: signal(true).asReadonly(),
          isAuthenticated: signedIn.asReadonly(),
          busy: signal(false).asReadonly(),
          error: signal(null).asReadonly(),
          user: () => (signedIn() ? { subject: 'customer-1', displayName: null, roles: [] } : null),
          initialize: vi.fn().mockResolvedValue(undefined),
          signIn,
          signOut: vi.fn().mockResolvedValue(undefined),
        },
      },
      {
        provide: BreakpointObserver,
        useValue: { observe: () => of({ matches: options.wide ?? false, breakpoints: {} }) },
      },
    ],
  });

  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url);
  const host = harness.fixture.nativeElement as HTMLElement;
  const settle = async (): Promise<void> => {
    await harness.fixture.whenStable();
    harness.detectChanges();
    // A tap goes through several promises (profile, tray, the menu again), which no pending task announces.
    await new Promise((resolve) => setTimeout(resolve));
    await harness.fixture.whenStable();
    harness.detectChanges();
  };
  await settle();

  const text = (element: Element | null | undefined = host): string =>
    (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const nameOf = (element: Element): string => element.getAttribute('aria-label') ?? text(element);
  const button = (name: string): HTMLButtonElement | undefined =>
    Array.from(host.querySelectorAll('button')).find((candidate) => nameOf(candidate) === name);

  return {
    host,
    harness,
    settle,
    text,
    nameOf,
    button,
    tray,
    signIn,
    catalog,
    customer,
    url: () => TestBed.inject(Router).url,
    press: async (name: string): Promise<void> => {
      const target = button(name) ?? Array.from(document.querySelectorAll('button')).find((b) => nameOf(b) === name);
      if (!target) throw new Error(`no button "${name}" on: ${text(document.body)}`);
      target.click();
      await settle();
    },
    /** The list under a heading of the market, as "name | words" rows. */
    under: (heading: string): string[] => {
      const section = Array.from(host.querySelectorAll('section')).find((s) => text(s.querySelector('h2')) === heading);
      return Array.from(section?.querySelectorAll('li') ?? []).map((row) => text(row));
    },
    dish: (name: string): HTMLElement => {
      const card = Array.from(host.querySelectorAll<HTMLElement>('article')).find((a) => text(a.querySelector('h3')) === name);
      if (!card) throw new Error(`no dish "${name}"`);
      return card;
    },
    trayLink: (): HTMLAnchorElement | null => host.querySelector<HTMLAnchorElement>('header a[href="/cart"]'),
    trayBar: (): HTMLAnchorElement | undefined =>
      Array.from(host.querySelectorAll<HTMLAnchorElement>('main a[href="/cart"]')).find((a) => text(a).includes('See your tray')),
  };
}

const ADD_PLATE = 'Add Mixed Grill Plate to your tray';
const ADD_SHAWARMA = 'Add Chicken Shawarma to your tray';

beforeEach(() => sessionStorage.clear());
afterEach(() => sessionStorage.clear());

describe('the market', () => {
  const kitchens = [
    kitchen(1, 'El Fawwal', RestaurantOpenState.OutsideOpeningHours),
    kitchen(2, 'Cairo Grill', RestaurantOpenState.Open),
    kitchen(3, 'Om Hassan’s Kitchen', RestaurantOpenState.ClosedForNow),
    kitchen(4, 'Nile Pizza', RestaurantOpenState.Open),
  ];

  it.each([false, true])('shows a guest the kitchens, the sentence and one "Sign in", without a tray (wide: %s)', async (wide) => {
    const app = await openApp('/restaurants', { kitchens, wide });

    expect(app.text(app.host.querySelector('h1'))).toBe('Just order. We’ve got the rest.');
    expect(app.text()).toContain('Cairo Grill');
    expect(Array.from(app.host.querySelectorAll('button')).filter((b) => app.text(b) === 'Sign in')).toHaveLength(1);
    expect(app.host.querySelector('a[href="/cart"]')).toBeNull();
    expect(app.text()).not.toContain('Deliver to');
  });

  it('puts open kitchens first, then "Closed now", and asks for 50', async () => {
    const app = await openApp('/restaurants', { kitchens });

    expect(app.catalog.getRestaurants).toHaveBeenCalledWith({ pageSize: 50 });
    const headings = Array.from(app.host.querySelectorAll('main h2')).map((h) => app.text(h));
    expect(headings).toEqual(['Open now', 'Closed now']);
    expect(app.under('Open now').map((row) => /Cairo Grill|Nile Pizza/.exec(row)?.[0])).toEqual(['Cairo Grill', 'Nile Pizza']);
    expect(app.under('Closed now')).toHaveLength(2);
  });

  it('says when a closed kitchen opens, and gives a paused one no time', async () => {
    const app = await openApp('/restaurants', { kitchens });
    const [closed, paused] = app.under('Closed now');

    expect(closed).toContain('Opens at 6:00 AM');
    expect(paused).toContain('Closed for now');
    expect(paused).not.toMatch(/\d:\d\d|AM|PM|Paused/);
    expect(app.under('Open now')[0]).toContain('Open till 11:59 PM');
  });

  it('says so when nobody is cooking, and keeps the closed kitchens below', async () => {
    const app = await openApp('/restaurants', { kitchens: kitchens.filter((k) => !k.isActive) });

    expect(app.text()).toContain('Nobody is cooking right now');
    expect(app.text()).toContain('You can still read the menus.');
    expect(app.under('Closed now')).toHaveLength(2);
    expect(app.text()).not.toContain('Open now');
  });

  it('greets a customer by the first name, with the default address and the tray on top', async () => {
    const app = await openApp('/restaurants', { kitchens, signedIn: true, tray: new TrayServer().holds(7, 101, 2).holds(7, 102, 1) });

    expect(app.text(app.host.querySelector('h1'))).toBe('Hi Mona. Who’s cooking?');
    expect(app.text(app.host.querySelector('header'))).toContain('Deliver to 14, 26 July Street');
    const tray = app.trayLink();
    expect(tray && app.nameOf(tray)).toBe('Your tray, 3 dishes');
    expect(app.button('Sign out')).toBeDefined();
  });

  it('greets a customer whose name is not known without one', async () => {
    const app = await openApp('/restaurants', {
      kitchens,
      signedIn: true,
      profile: throwError(() => failure(500, AppErrorCode.Unknown)),
    });

    expect(app.text(app.host.querySelector('h1'))).toBe('Hi there. Who’s cooking?');
  });

  it('loads the first photos at once and the rest only when they come near', async () => {
    const many = Array.from({ length: 12 }, (_, i) => kitchen(i + 1, `Kitchen ${i + 1}`, RestaurantOpenState.Open));
    const app = await openApp('/restaurants', { kitchens: many });
    const loading = Array.from(app.host.querySelectorAll('main img')).map((img) => img.getAttribute('loading'));

    expect(loading.slice(0, 3)).toEqual(['eager', 'eager', 'eager']);
    expect(loading.at(-1)).toBe('lazy');
  });
});

describe('a kitchen', () => {
  it('shows its photo, hours, description and dishes with one price format', async () => {
    const app = await openApp('/restaurants/7');

    expect(app.text(app.host.querySelector('h1'))).toBe('Cairo Grill');
    expect(app.host.querySelector('main img')?.getAttribute('src')).toBe(openMenu.imageUrl);
    expect(app.host.querySelector('main img')?.getAttribute('loading')).toBe('eager');
    expect(app.text()).toContain('Open till 11:00 PM');
    expect(app.text()).toContain('Charcoal grilled meals and sides.');
    expect(app.text(app.dish('Mixed Grill Plate'))).toContain('EGP 185');
    expect(app.text(app.dish('Mixed Grill Plate'))).not.toContain('185.00');
    expect(app.text(app.dish('Chicken Shawarma'))).toContain('EGP 95.50');
  });

  it('has a way back, and no tabs under its own bar, on a phone', async () => {
    const app = await openApp('/restaurants/7');

    expect(app.host.querySelector('header a[aria-label="Back to the market"]')?.getAttribute('href')).toBe('/restaurants');
    expect(app.host.querySelector('tal-tab-bar')).toBeNull();
  });

  // Issue #59: a direct link is all this needs. The list is never asked, so its first page doesn't matter.
  it.each([
    ['closed', closedMenu, 'Opens at 10:00 AM'],
    ['paused', pausedMenu, 'Closed for now'],
  ])('that is %s can be read, says so, and takes no dish', async (_, menu, words) => {
    for (const signedIn of [false, true]) {
      const app = await openApp('/restaurants/7', { menu: of(menu), signedIn });

      expect(app.text()).toContain(words);
      expect(app.text()).toContain('You can look around');
      expect(app.text()).toContain('EGP 185');
      expect(app.catalog.getRestaurants).not.toHaveBeenCalled();

      const buttons = Array.from(app.host.querySelectorAll<HTMLButtonElement>('article button'));
      expect(buttons).toHaveLength(2);
      for (const add of buttons) {
        expect(add.disabled).toBe(true);
        add.click();
      }
      await app.settle();
      expect(app.tray.adds).toEqual([]);
      expect(app.signIn).not.toHaveBeenCalled();
      expect(sessionStorage).toHaveLength(0);
    }
  });

  it('that is paused never shows a time', async () => {
    const app = await openApp('/restaurants/7', { menu: of(pausedMenu) });

    expect(app.text(app.host.querySelector('main'))).not.toMatch(/\d:\d\d|\bAM\b|\bPM\b|Paused/);
  });

  it('that is closed offers the way to the open ones', async () => {
    const app = await openApp('/restaurants/7', { menu: of(closedMenu) });

    const link = Array.from(app.host.querySelectorAll('main a')).find((a) => app.text(a) === 'See who’s open now');
    expect(link?.getAttribute('href')).toBe('/restaurants');
  });

  it('that is closed lets a dish on the tray go, but not grow', async () => {
    const app = await openApp('/restaurants/7', { menu: of(closedMenu), signedIn: true, tray: new TrayServer().holds(7, 101, 2) });

    expect(app.button('Add one more Mixed Grill Plate')?.disabled).toBe(true);
    await app.press('Take off one Mixed Grill Plate');
    expect(app.tray.quantityOf(101)).toBe(1);
  });

  it('is not guessed to be closed when the answer has no open state', async () => {
    const { openState: _state, isOpen: _open, ...withoutState } = openMenu;
    const app = await openApp('/restaurants/7', { menu: of(withoutState), signedIn: true });

    expect(app.text()).not.toContain('Closed');
    await app.press(ADD_PLATE);
    expect(app.tray.adds).toHaveLength(1);
  });

  it('that did not load says so and offers another try, and never says closed', async () => {
    const app = await openApp('/restaurants/7', { menu: throwError(() => failure(503, AppErrorCode.Unknown)) });

    expect(app.text(app.host.querySelector('[role="alert"]'))).toContain('We couldn’t load this kitchen');
    expect(app.text()).not.toContain('losed');
    expect(app.text()).not.toContain('A raw backend sentence');

    app.catalog.getRestaurantMenu.mockReturnValue(of(openMenu));
    await app.press('Try again');
    expect(app.text()).toContain('Mixed Grill Plate');
  });

  it('keeps a dish that ran out, in words and without a button', async () => {
    const app = await openApp('/restaurants/7', { signedIn: true, tray: new TrayServer().holds(7, 103, 1) });

    expect(app.text(app.dish('Shish Tawook & Rice'))).toContain('Ran out');
    expect(app.dish('Shish Tawook & Rice').querySelector('button')).toBeNull();
    // The tray still holds it, and the bar counts it, so the menu says so too.
    expect(app.text(app.dish('Shish Tawook & Rice'))).toContain('1 on your tray');
  });

  it('shows how many of a dish are on the tray, and changes them in place', async () => {
    const app = await openApp('/restaurants/7', { signedIn: true, tray: new TrayServer().holds(7, 101, 2) });

    expect(app.text(app.dish('Mixed Grill Plate'))).toContain('On your tray: 2');
    expect(app.text(app.dish('Chicken Shawarma'))).not.toContain('On your tray');

    await app.press('Add one more Mixed Grill Plate');
    expect(app.text(app.dish('Mixed Grill Plate'))).toContain('On your tray: 3');
    await app.press('Take off one Mixed Grill Plate');
    await app.press('Take off one Mixed Grill Plate');
    expect(app.text(app.dish('Mixed Grill Plate'))).toContain('On your tray: 1');
    await app.press('Take Mixed Grill Plate off your tray');
    expect(app.tray.quantityOf(101)).toBe(0);
    expect(app.button(ADD_PLATE)).toBeDefined();
  });

  it('tells a screen reader what a tap did, without covering the page with it', async () => {
    const app = await openApp('/restaurants/7', { signedIn: true });
    const said = (): string => app.text(app.host.querySelector('[role="status"]'));
    expect(said()).toBe('');

    await app.press(ADD_PLATE);
    expect(said()).toBe('On your tray: 1 Mixed Grill Plate');
    expect(app.host.querySelector('tal-strip')).toBeNull();
    await app.press('Take Mixed Grill Plate off your tray');
    expect(said()).toBe('Mixed Grill Plate is off your tray');
  });

  it('keeps the keyboard on the dish when "+" becomes a counter and back', async () => {
    const app = await openApp('/restaurants/7', { signedIn: true });

    app.button(ADD_PLATE)?.focus();
    await app.press(ADD_PLATE);
    expect(document.activeElement && app.nameOf(document.activeElement)).toBe('Add one more Mixed Grill Plate');

    app.button('Take Mixed Grill Plate off your tray')?.focus();
    await app.press('Take Mixed Grill Plate off your tray');
    expect(document.activeElement && app.nameOf(document.activeElement)).toBe(ADD_PLATE);
  });

  it('keeps the keyboard on the dish when a closed kitchen lets the last one go', async () => {
    const tray = new TrayServer().holds(7, 101, 1);
    const app = await openApp('/restaurants/7', { signedIn: true, tray, menu: of(closedMenu) });

    app.button('Take Mixed Grill Plate off your tray')?.focus();
    await app.press('Take Mixed Grill Plate off your tray');
    expect(app.dish('Mixed Grill Plate').contains(document.activeElement)).toBe(true);
  });

  it('takes the last one off once, however fast the taps are', async () => {
    const app = await openApp('/restaurants/7', { signedIn: true, tray: new TrayServer().holds(7, 101, 1) });

    const bin = app.button('Take Mixed Grill Plate off your tray');
    bin?.click();
    bin?.click();
    await app.settle();
    expect(app.tray.api.removeCartItem).toHaveBeenCalledOnce();
  });

  it('has a bar with the dishes and the total of the API, which takes its own room at the end of the page', async () => {
    const app = await openApp('/restaurants/7', { signedIn: true, tray: new TrayServer().holds(7, 101, 2).holds(7, 102, 1) });

    const bar = app.trayBar();
    expect(app.text(bar)).toMatch(/3.*See your tray.*EGP 465$/);
    expect(app.host.querySelector('main')?.querySelector('.fixed')).toBeNull();
    // It comes after the dishes, so the end of the page is above it and not under it.
    const last = Array.from(app.host.querySelectorAll('article')).at(-1);
    expect(last && bar && last.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('has no bar while the tray is empty, and none for a guest', async () => {
    expect((await openApp('/restaurants/7', { signedIn: true })).trayBar()).toBeUndefined();
    const guest = await openApp('/restaurants/7');
    expect(guest.trayBar()).toBeUndefined();
    expect(guest.trayLink()).toBeNull();
  });

  it('says so when a dish could not be added, and shows what the kitchen says now', async () => {
    const tray = new TrayServer();
    const app = await openApp('/restaurants/7', { signedIn: true, tray });

    tray.addFailure = failure(409, AppErrorCode.ProductUnavailable);
    app.catalog.getRestaurantMenu.mockReturnValue(of({ ...openMenu, products: [{ ...plate, isAvailable: false }, shawarma] }));
    await app.press(ADD_PLATE);

    expect(app.text(app.host.querySelector('[role="status"]'))).toContain('Mixed Grill Plate ran out');
    expect(app.text(app.dish('Mixed Grill Plate'))).toContain('Ran out');
    expect(app.text()).not.toContain('Unprocessable Entity');
  });
});

describe('the dish a guest chose', () => {
  /** A guest taps "+" in the kitchen and leaves for the sign-in page. */
  async function chooseAsGuest(name = ADD_PLATE): Promise<string> {
    const guest = await openApp('/restaurants/7');
    await guest.press(name);
    expect(guest.tray.adds).toEqual([]);
    expect(guest.signIn).toHaveBeenCalledOnce();
    return guest.signIn.mock.calls[0]?.[0] ?? '';
  }

  it('is remembered as three numbers only', async () => {
    await chooseAsGuest();

    expect(sessionStorage).toHaveLength(1);
    const stored: unknown = JSON.parse(sessionStorage.getItem(sessionStorage.key(0) ?? '') ?? '');
    expect(stored).toEqual({ restaurantId: 7, productId: 101, quantity: 1 });
    expect(localStorage).toHaveLength(0);
  });

  it('is on the tray once after sign-in, in the same kitchen, and a reload does not add it again', async () => {
    const returnUrl = await chooseAsGuest();
    expect(returnUrl).toBe('/restaurants/7');

    const tray = new TrayServer();
    const back = await openApp(returnUrl, { signedIn: true, tray });
    expect(tray.adds).toEqual([{ restaurantId: 7, productId: 101, quantity: 1 }]);
    expect(back.text()).toContain('We kept your dish, Mona');
    expect(back.text()).toContain('1 Mixed Grill Plate is on your tray');
    expect(sessionStorage).toHaveLength(0);

    const reloaded = await openApp(returnUrl, { signedIn: true, tray });
    expect(tray.adds).toHaveLength(1);
    expect(reloaded.text(reloaded.dish('Mixed Grill Plate'))).toContain('On your tray: 1');
    expect(reloaded.text()).not.toContain('We kept your dish');
  });

  it('is forgotten before it is sent, so a reload in the middle cannot send it twice', async () => {
    const returnUrl = await chooseAsGuest();
    const tray = new TrayServer();
    let storedWhileSending = -1;
    tray.api.addCartItem.mockImplementation(({ addCartItemRequest }) => {
      storedWhileSending = sessionStorage.length;
      tray.adds.push(addCartItemRequest);
      return new Observable<CartResponse>();
    });
    await openApp(returnUrl, { signedIn: true, tray });

    expect(tray.adds).toHaveLength(1);
    expect(storedWhileSending).toBe(0);
  });

  it('waits for a new customer to make a profile first', async () => {
    const returnUrl = await chooseAsGuest();
    const tray = new TrayServer();
    const missing = throwError(() => failure(404, AppErrorCode.ProfileNotCreated));

    const onboarding = await openApp(returnUrl, { signedIn: true, tray, profile: missing });
    await vi.waitFor(() => expect(onboarding.url()).toBe('/onboarding?returnUrl=%2Frestaurants%2F7'));
    await onboarding.settle();
    expect(tray.adds).toEqual([]);

    // The profile exists now, and onboarding sends the customer back by itself.
    onboarding.customer.getProfile.mockReturnValue(of(mona));
    onboarding.harness.fixture.debugElement
      .query((element) => element.name === 'tal-onboarding-form')
      .triggerEventHandler('onSubmitResult', { fullName: 'Mona', age: 30, phoneNumber: null });
    await vi.waitFor(() => expect(onboarding.url()).toBe('/restaurants/7'));
    await vi.waitFor(() => expect(tray.adds).toHaveLength(1));
  });

  it('asks first when the tray holds dishes of another kitchen, and "keep" changes nothing', async () => {
    const returnUrl = await chooseAsGuest();
    const tray = new TrayServer().holds(9, 900, 3);
    const back = await openApp(returnUrl, { signedIn: true, tray });

    await vi.waitFor(() => expect(document.querySelector('tal-cross-restaurant-dialog')).not.toBeNull());
    expect(tray.quantityOf(900)).toBe(3);
    await back.press('Keep Current Cart');

    expect(tray.quantityOf(900)).toBe(3);
    expect(tray.quantityOf(101)).toBe(0);
    expect(back.text()).not.toContain('We kept your dish');
    expect(sessionStorage).toHaveLength(0);
  });

  it('starts a new tray when the customer says so', async () => {
    const returnUrl = await chooseAsGuest();
    const tray = new TrayServer().holds(9, 900, 3);
    const back = await openApp(returnUrl, { signedIn: true, tray });

    await vi.waitFor(() => expect(document.querySelector('tal-cross-restaurant-dialog')).not.toBeNull());
    await back.press('Clear Cart & Add');
    await vi.waitFor(() => expect(tray.quantityOf(101)).toBe(1));
    await back.settle();
    expect(tray.quantityOf(900)).toBe(0);
    expect(back.text()).toContain('We kept your dish, Mona');
  });

  it.each([
    ['ran out', of({ ...openMenu, products: [{ ...plate, isAvailable: false }] }), 'Mixed Grill Plate ran out'],
    ['belongs to a kitchen that closed', of(closedMenu), 'Cairo Grill has closed'],
    ['belongs to a kitchen that paused', of(pausedMenu), 'Cairo Grill has closed'],
  ])('is not sent when it %s, and the app says so', async (_, menu, words) => {
    const returnUrl = await chooseAsGuest();
    const app = await openApp(returnUrl, { signedIn: true, menu });

    expect(app.text(app.host.querySelector('[role="status"]'))).toContain(words);
    expect(app.tray.adds).toEqual([]);
    expect(sessionStorage).toHaveLength(0);
  });

  it.each([
    [AppErrorCode.ProductUnavailable, 'Mixed Grill Plate ran out'],
    [AppErrorCode.RestaurantClosed, 'Cairo Grill has closed'],
    [AppErrorCode.Unknown, 'We couldn’t add Mixed Grill Plate'],
  ])('says so when the server refuses it with %s', async (code, words) => {
    const returnUrl = await chooseAsGuest();
    const tray = new TrayServer();
    tray.addFailure = failure(422, code);
    const app = await openApp(returnUrl, { signedIn: true, tray });

    expect(app.text(app.host.querySelector('[role="status"]'))).toContain(words);
    expect(app.text()).not.toContain('We kept your dish');
    expect(app.text()).not.toContain('Unprocessable Entity');
    expect(tray.adds).toHaveLength(1);
  });

  it('is forgotten when the guest gives up signing in and comes back', async () => {
    const returnUrl = await chooseAsGuest();
    await openApp(returnUrl);
    expect(sessionStorage).toHaveLength(0);

    const later = await openApp(returnUrl, { signedIn: true });
    expect(later.tray.adds).toEqual([]);
  });

  it('is forgotten when the customer signs in from somewhere else', async () => {
    await chooseAsGuest();
    const elsewhere = await openApp('/restaurants', { signedIn: true });
    expect(sessionStorage).toHaveLength(0);

    await elsewhere.harness.navigateByUrl('/restaurants/7');
    await elsewhere.settle();
    expect(elsewhere.tray.adds).toEqual([]);
  });

  it('is forgotten when the guest then uses the "Sign in" button', async () => {
    const guest = await openApp('/restaurants/7');
    await guest.press(ADD_SHAWARMA);
    expect(sessionStorage).toHaveLength(1);

    await guest.press('Sign in');
    expect(sessionStorage).toHaveLength(0);
  });

  it('is forgotten when a new customer goes back from the profile form, so Back is no trap', async () => {
    const missing = throwError(() => failure(404, AppErrorCode.ProfileNotCreated));
    const app = await openApp('/restaurants/7', { signedIn: true, profile: missing });
    await app.press(ADD_PLATE);
    await vi.waitFor(() => expect(app.url()).toContain('/onboarding'));

    TestBed.inject(Router).setUpLocationChangeListener();
    TestBed.inject(Location).back();
    await vi.waitFor(() => expect(app.url()).toBe('/restaurants/7'));
    await app.settle();
    await app.settle();
    expect(app.url()).toBe('/restaurants/7');
    expect(sessionStorage).toHaveLength(0);
  });

  it('does not pull a customer to the profile form who has already left the kitchen', async () => {
    const profile = new Subject<ProfileResponse>();
    const app = await openApp('/restaurants/7', { signedIn: true, profile });
    await app.press(ADD_PLATE);
    await app.harness.navigateByUrl('/restaurants');

    profile.error(failure(404, AppErrorCode.ProfileNotCreated));
    await app.settle();
    expect(app.url()).toBe('/restaurants');
    expect(sessionStorage).toHaveLength(0);
  });

  it('survives something unreadable in the storage', async () => {
    await chooseAsGuest();
    sessionStorage.setItem(sessionStorage.key(0) ?? '', '{"restaurantId":"7"');

    const app = await openApp('/restaurants/7', { signedIn: true });
    expect(app.text()).toContain('Mixed Grill Plate');
    expect(app.tray.adds).toEqual([]);
  });
});
