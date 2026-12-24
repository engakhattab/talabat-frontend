import { BreakpointObserver } from '@angular/cdk/layout';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AddAddressRequest,
  AddCartItemRequest,
  AddressResponse,
  AddressesApiService,
  CartApiService,
  CartResponse,
  CatalogApiService,
  CheckoutApiService,
  CustomerApiService,
  CustomerOrderStatus,
  MenuProductDto,
  MenuResponse,
  OrderDetailResponse,
  OrderListResponse,
  OrderSummaryDto,
  OrdersApiService,
  ProfileResponse,
  RestaurantOpenState,
  RestaurantSummaryDto,
  UpdateCartItemRequest,
  UpdateProfileRequest,
} from '@talabat/api-customer';
import { AUTH_APP_OPTIONS, AuthStore } from '@talabat/core-auth';
import { APP_CONFIG } from '@talabat/core-config';
import { BehaviorSubject, Observable, defer, map, of, throwError } from 'rxjs';

import { routes } from '../app.routes';
import { CUSTOMER_AUTH_OPTIONS } from '../core/auth/customer-auth-options';
import { CUSTOMER_POLL_INTERVALS } from '../core/config/customer-poll-intervals';
import { AppError, AppErrorCode } from '../core/errors/app-error';
import { customerRouterFeatures } from '../core/router/customer-router-features';

/**
 * The Customer app for tests at the seam the specs name (specs/008, Testing Decisions): the routes, the shell, the pages
 * and the stores are real; only the generated services, the breakpoint and the auth store are doubles.
 */
export const egp = (amount: number) => ({ amount, currency: 'EGP' });

export const plate: MenuProductDto = {
  id: 101,
  name: 'Mixed Grill Plate',
  description: 'Kofta and shish tawook with rice and salad.',
  price: egp(185),
  isAvailable: true,
  imageUrl: 'https://api.example.test/plate.webp',
};
export const shawarma: MenuProductDto = {
  id: 102,
  name: 'Chicken Shawarma',
  description: 'Garlic sauce and pickles.',
  price: egp(95.5),
  isAvailable: true,
  imageUrl: null,
};
export const tawook: MenuProductDto = {
  id: 103,
  name: 'Shish Tawook & Rice',
  description: 'Charred chicken, grilled tomato.',
  price: egp(160),
  isAvailable: false,
  imageUrl: null,
};

export const openMenu: MenuResponse = {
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
export const closedMenu: MenuResponse = { ...openMenu, isOpen: false, openState: RestaurantOpenState.OutsideOpeningHours };
export const pausedMenu: MenuResponse = { ...openMenu, isOpen: false, openState: RestaurantOpenState.ClosedForNow };

export const kitchen = (id: number, name: string, openState: RestaurantOpenState): RestaurantSummaryDto => ({
  id,
  name,
  description: `${name} cooks.`,
  imageUrl: `https://api.example.test/${id}.webp`,
  isActive: openState === RestaurantOpenState.Open,
  opensAt: '06:00:00',
  closesAt: '23:59:59.9999999',
  openState,
});

export const mona: ProfileResponse = {
  id: 12,
  fullName: 'Mona Abdel Rahman',
  age: 30,
  phoneNumber: null,
  addresses: [
    { id: 1, street: 'Brazil Street', buildingNumber: '7', floor: '5', city: 'Cairo', isDefault: false },
    { id: 2, street: '26 July Street', buildingNumber: '14', floor: '3', city: 'Cairo', isDefault: true },
  ],
};

/** The order the kitchen got, as the order page reads it. */
export const sentOrder: OrderDetailResponse = {
  id: 35,
  customerId: 12,
  restaurantId: 7,
  restaurantName: 'Cairo Grill',
  status: CustomerOrderStatus.Placed,
  deliveryAgentAssigned: false,
  cancelledBy: null,
  reasonCode: null,
  placedAt: '2026-12-24T18:30:00Z',
  deliveryAddress: { street: '26 July Street', buildingNumber: '14', floor: '3', city: 'Cairo' },
  items: [{ productName: 'Mixed Grill Plate', unitPrice: egp(185), quantity: 2, lineTotal: egp(370), productId: 101 }],
  total: egp(465),
  timeline: { acceptedAt: null, preparingAt: null, readyAt: null, onTheWayAt: null, deliveredAt: null, endedAt: null },
  deliveryAgentFirstName: null,
};

/** An answer that never came back: maybe the request arrived, maybe not. */
export const lostAnswer: AppError = {
  status: 0,
  code: AppErrorCode.Unknown,
  title: 'Cannot reach the server',
  isNetworkError: true,
};

export const failure = (status: number, code: AppErrorCode, title = 'Unprocessable Entity'): AppError => ({
  status,
  code,
  title,
  detail: 'A raw backend sentence.',
  isNetworkError: false,
});

const KITCHEN_NAMES = new Map([
  [7, 'Cairo Grill'],
  [8, 'Nile Pizza'],
]);

/** The server's side of the tray. It outlives a reload of the app, as the real one does. */
export class TrayServer {
  readonly adds: AddCartItemRequest[] = [];
  addFailure: AppError | null = null;
  /** What the server says the tray costs. On purpose not the sum of its lines: the app may add nothing up. */
  total = 465;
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

  empty(): void {
    this.quantities.clear();
    this.restaurantId = null;
  }

  readonly api = {
    getCart: vi.fn((): Observable<CartResponse> => defer(() => of(this.cart()))),
    clearCart: vi.fn((): Observable<unknown> => {
      this.empty();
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
      ({ productId, updateCartItemRequest }: { productId: number; updateCartItemRequest: UpdateCartItemRequest }): Observable<CartResponse> => {
        this.quantities.set(productId, updateCartItemRequest.quantity);
        return of(this.cart());
      },
    ),
    removeCartItem: vi.fn(({ productId }: { productId: number }): Observable<CartResponse> => {
      this.quantities.delete(productId);
      return of(this.cart());
    }),
  };

  cart(): CartResponse {
    const items = [...this.quantities].map(([productId, quantity]) => {
      const dish = this.menu().find(({ id }) => id === productId);
      const unitPrice = dish?.price ?? egp(10);
      return {
        productId,
        productName: dish?.name ?? `Dish ${productId}`,
        unitPrice,
        quantity,
        lineTotal: egp(unitPrice.amount * quantity),
      };
    });
    return {
      id: items.length > 0 ? 1 : null,
      customerId: 12,
      restaurantId: this.restaurantId,
      restaurantName: this.restaurantId === null ? null : (KITCHEN_NAMES.get(this.restaurantId) ?? 'Somewhere'),
      status: items.length > 0 ? 'Active' : 'Empty',
      items,
      total: egp(items.length > 0 ? this.total : 0),
    };
  }
}

/** The server's side of the customer: the name, the phone and the addresses. It outlives a reload too. */
export class ProfileServer {
  constructor(public profile: ProfileResponse = mona) {}

  readonly api = {
    getProfile: vi.fn((): Observable<ProfileResponse> => defer(() => of(this.profile))),
    createProfile: vi.fn((): Observable<ProfileResponse> => of(mona)),
    updateProfile: vi.fn(({ updateProfileRequest }: { updateProfileRequest: UpdateProfileRequest }): Observable<ProfileResponse> => {
      this.profile = { ...this.profile, ...updateProfileRequest };
      return of(this.profile);
    }),
  };

  readonly addresses = {
    addAddress: vi.fn(({ addAddressRequest }: { addAddressRequest: AddAddressRequest }): Observable<AddressResponse> =>
      of(this.save(addAddressRequest)),
    ),
    setDefaultAddress: vi.fn(({ addressId }: { addressId: number }): Observable<ProfileResponse> => {
      this.keep(this.profile.addresses.map((address) => ({ ...address, isDefault: address.id === addressId })));
      return of(this.profile);
    }),
    /** As the real one: nobody else becomes the default when the default goes. */
    removeAddress: vi.fn(({ addressId }: { addressId: number }): Observable<unknown> => {
      this.keep(this.profile.addresses.filter(({ id }) => id !== addressId));
      return of(null);
    }),
  };

  private keep(addresses: AddressResponse[]): void {
    this.profile = { ...this.profile, addresses };
  }

  save({ makeDefault, ...address }: AddAddressRequest): AddressResponse {
    const saved: AddressResponse = { ...address, id: 90 + this.profile.addresses.length, isDefault: makeDefault };
    const others = makeDefault ? this.profile.addresses.map((other) => ({ ...other, isDefault: false })) : this.profile.addresses;
    this.profile = { ...this.profile, addresses: [...others, saved] };
    return saved;
  }
}

export interface AppOptions {
  readonly signedIn?: boolean;
  /** The width of the window. `wide` is short for 1024px, and a phone has 390px. */
  readonly width?: number;
  readonly wide?: boolean;
  readonly kitchens?: readonly RestaurantSummaryDto[];
  readonly menu?: Observable<unknown>;
  readonly profile?: Observable<ProfileResponse>;
  readonly tray?: TrayServer;
  readonly customer?: ProfileServer;
  /** The answer to "Send to the kitchen". Without it the order arrives and the server empties the tray. */
  readonly checkout?: () => Observable<unknown>;
  readonly subject?: string;
  /** The order behind `/orders/…`. Without it, the one that was just sent. */
  readonly order?: OrderDetailResponse;
  /** The customer's orders, newest first, as they are at each request. */
  readonly history?: () => readonly OrderSummaryDto[];
  /** How often the order pages and the strip ask. Ten minutes, unless a test is about asking. */
  readonly pollMs?: number;
}

/** Starts the app at a URL, as a browser does after a full page load. */
export async function openApp(url: string, options: AppOptions = {}) {
  TestBed.resetTestingModule();
  const signedIn = signal(options.signedIn ?? false);
  const tray = options.tray ?? new TrayServer();
  const signIn = vi.fn<(returnUrl: string) => Promise<void>>().mockResolvedValue(undefined);
  const askedToSignOut = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const renew = vi.fn<() => Promise<boolean>>().mockResolvedValue(true);
  const subject = signal(options.subject ?? 'customer-1');
  const width = new BehaviorSubject(options.width ?? (options.wide ? 1024 : 390));
  const catalog = {
    getRestaurants: vi.fn().mockReturnValue(
      of({ items: options.kitchens ?? [], page: 1, pageSize: 50, totalCount: options.kitchens?.length ?? 0 }),
    ),
    getRestaurantMenu: vi.fn().mockReturnValue(options.menu ?? of(openMenu)),
  };
  const server = options.customer ?? new ProfileServer();
  const customer = server.api;
  if (options.profile) customer.getProfile.mockReturnValue(options.profile);
  const checkout = vi.fn((): Observable<unknown> => {
    if (options.checkout) return options.checkout();
    tray.empty();
    return of({ orderId: sentOrder.id });
  });
  const orders = {
    getOrders: vi.fn((): Observable<OrderListResponse> =>
      defer(() => {
        const items = [...(options.history?.() ?? [])];
        return of({ items, page: 1, pageSize: 10, totalCount: items.length });
      }),
    ),
    getOrderDetails: vi.fn((): Observable<OrderDetailResponse> => of(options.order ?? sentOrder)),
  };

  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes, ...customerRouterFeatures),
      { provide: CatalogApiService, useValue: catalog },
      { provide: CartApiService, useValue: tray.api },
      { provide: CustomerApiService, useValue: customer },
      { provide: AddressesApiService, useValue: server.addresses },
      { provide: CheckoutApiService, useValue: { checkout } },
      { provide: OrdersApiService, useValue: orders },
      { provide: CUSTOMER_POLL_INTERVALS, useValue: { orderStatusPollMs: options.pollMs ?? 600_000, orderListPollMs: options.pollMs ?? 600_000 } },
      {
        provide: APP_CONFIG,
        useValue: {
          identityAuthority: 'https://identity.example.test',
          apiBaseUrl: 'https://api.example.test',
          clientId: 'customer-spa',
          scopes: 'openid profile',
        },
      },
      { provide: AUTH_APP_OPTIONS, useValue: CUSTOMER_AUTH_OPTIONS },
      {
        provide: AuthStore,
        useValue: {
          initialized: signal(true).asReadonly(),
          isAuthenticated: signedIn.asReadonly(),
          busy: signal(false).asReadonly(),
          error: signal(null).asReadonly(),
          user: () => (signedIn() ? { subject: subject(), displayName: null, roles: [] } : null),
          initialize: vi.fn().mockResolvedValue(undefined),
          signIn,
          renew,
          signOut: askedToSignOut,
        },
      },
      {
        provide: BreakpointObserver,
        useValue: {
          observe: (query: string) => {
            const from = Number(/min-width: (\d+)px/.exec(query)?.[1]);
            return width.pipe(map((pixels) => ({ matches: pixels >= from, breakpoints: {} })));
          },
        },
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
    renew,
    askedToSignOut,
    catalog,
    customer,
    addresses: server.addresses,
    server,
    checkout,
    orders,
    /** Another width of the window, as after turning a tablet. */
    resizeTo: async (pixels: number): Promise<void> => {
      width.next(pixels);
      await settle();
    },
    /** The session is over, for example because another tab signed out. */
    signOut: async (): Promise<void> => {
      signedIn.set(false);
      await settle();
    },
    /** Somebody else uses this browser: out, and in again with another account. */
    signInAs: async (other: string): Promise<void> => {
      signedIn.set(false);
      await settle();
      subject.set(other);
      signedIn.set(true);
      await settle();
    },
    goTo: async (path: string): Promise<void> => {
      await TestBed.inject(Router).navigateByUrl(path);
      await settle();
    },
    /** The tray beside the page (D11), or `null` while there is none. */
    column: (): HTMLElement | null => host.querySelector<HTMLElement>('aside[aria-label="Your tray"]'),
    /** The question on top of the page, or `null`. */
    sheet: (): HTMLElement | null => document.querySelector<HTMLElement>('[role="dialog"]'),
    /** Waits for something that comes with its own file, like a sheet or the column. */
    until: async (happened: () => unknown): Promise<void> => {
      await vi.waitFor(async () => {
        await settle();
        if (!happened()) throw new Error(`still waiting on: ${text(document.body)}`);
      });
    },
    /** Writes into the field with this label. */
    write: async (label: string, value: string): Promise<void> => {
      const field = Array.from(document.querySelectorAll('label')).find((l) => text(l).startsWith(label))?.querySelector('input');
      if (!field) throw new Error(`no field "${label}" on: ${text(document.body)}`);
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
      await settle();
    },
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
