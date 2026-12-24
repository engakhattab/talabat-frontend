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

import { routes } from '../app.routes';
import { CUSTOMER_AUTH_OPTIONS } from '../core/auth/customer-auth-options';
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

export const failure = (status: number, code: AppErrorCode, title = 'Unprocessable Entity'): AppError => ({
  status,
  code,
  title,
  detail: 'A raw backend sentence.',
  isNetworkError: false,
});

/** The server's side of the tray. It outlives a reload of the app, as the real one does. */
export class TrayServer {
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

export interface AppOptions {
  readonly signedIn?: boolean;
  readonly wide?: boolean;
  readonly kitchens?: readonly RestaurantSummaryDto[];
  readonly menu?: Observable<unknown>;
  readonly profile?: Observable<ProfileResponse>;
  readonly tray?: TrayServer;
}

/** Starts the app at a URL, as a browser does after a full page load. */
export async function openApp(url: string, options: AppOptions = {}) {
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
