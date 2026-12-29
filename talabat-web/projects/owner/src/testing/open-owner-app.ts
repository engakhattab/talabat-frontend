import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import {
  AddProductRequestParams,
  CancelOrderRequestParams,
  GetOrderHistoryRequestParams,
  OrdersApiService,
  OwnedRestaurantDetailsResponse,
  OwnedRestaurantResponse,
  OwnerActiveOrderResponse,
  OwnerOrderHistoryResponse,
  OwnerOrderResponse,
  ProductResponse,
  ProductsApiService,
  RejectOrderRequestParams,
  RestaurantsApiService,
  UpdateDescriptionRequestParams,
  UpdateOpeningHoursRequestParams,
  UpdateProductRequestParams,
} from '@talabat/api-owner';
import { AUTH_APP_OPTIONS, AuthError, AuthStore, AuthUser } from '@talabat/core-auth';
import { EMPTY, Observable, of } from 'rxjs';

import { routes } from '../app/app.routes';
import { OWNER_AUTH_OPTIONS } from '../app/core/auth/owner-auth-options';
import { OWNER_POLL_INTERVALS } from '../app/core/config/owner-poll-intervals';
import { OWNER_URLS } from '../app/core/config/owner-urls';
import { installFakeAudio } from './fake-audio';

/** Two kitchens of one owner, as board 34 draws them. */
export const CAIRO_GRILL: OwnedRestaurantResponse = {
  id: 1,
  name: 'Cairo Grill',
  isListed: true,
  isPaused: false,
  isOpen: true,
  openingHours: { opensAt: '12:00:00', closesAt: '01:00:00' },
};
export const DOKKI: OwnedRestaurantResponse = { ...CAIRO_GRILL, id: 2, name: 'Cairo Grill, Dokki', isPaused: true, isOpen: false };

export const OWNER: AuthUser = { subject: 'owner-1', displayName: 'owner-1', roles: ['RestaurantOwner'] };

/** One kitchen as its own endpoint sends it: the same state, with the parts the board doesn't show. */
export function detailsOf(kitchen: OwnedRestaurantResponse): OwnedRestaurantDetailsResponse {
  return {
    ...kitchen,
    description: 'Charcoal grill in Zamalek since 1987.',
    pickupAddress: { street: 'Test Street', city: 'Cairo', buildingNumber: '1', floor: null },
  };
}

/** What the server answers to a change. The app reads it again, and ignores a body that isn't the changed thing. */
type ChangeAnswer = () => Observable<unknown>;

/**
 * Seam 1 of specs/009: the real routes, guards, stores and pages. Only the auth store, the generated client
 * and the sound of the browser are doubles. `user` is null for a signed-out person.
 */
export async function openOwnerApp(setup: {
  readonly user?: AuthUser | null;
  readonly restaurants: () => Observable<OwnedRestaurantResponse[]>;
  /** The active orders. Without this there are none. */
  readonly orders?: (request: { restaurantId: number }) => Observable<OwnerActiveOrderResponse[]>;
  readonly order?: (request: { orderId: number }) => Observable<OwnerOrderResponse>;
  readonly restaurant?: (request: { restaurantId: number }) => Observable<OwnedRestaurantDetailsResponse>;
  readonly accept?: ChangeAnswer;
  readonly startCooking?: ChangeAnswer;
  readonly ready?: ChangeAnswer;
  readonly resume?: ChangeAnswer;
  readonly pause?: ChangeAnswer;
  readonly saveHours?: (request: UpdateOpeningHoursRequestParams) => Observable<OwnedRestaurantDetailsResponse>;
  readonly saveDescription?: (request: UpdateDescriptionRequestParams) => Observable<OwnedRestaurantDetailsResponse>;
  /** The past orders. Without this there are none. */
  readonly history?: (request: GetOrderHistoryRequestParams) => Observable<OwnerOrderHistoryResponse>;
  readonly reject?: ChangeAnswer;
  readonly cancel?: ChangeAnswer;
  /** The menu. Without this it is empty. */
  readonly products?: () => Observable<ProductResponse[]>;
  readonly turnOff?: ChangeAnswer;
  readonly turnOn?: ChangeAnswer;
  readonly addDish?: (request: AddProductRequestParams) => Observable<ProductResponse>;
  readonly changeDish?: (request: UpdateProductRequestParams) => Observable<ProductResponse>;
  readonly removeDish?: ChangeAnswer;
  /** The browser stays silent until the first tap, as it does after a reload. */
  readonly soundBlocked?: boolean;
  /** A browser that knows no sound at all. */
  readonly soundMissing?: boolean;
}) {
  const audio = installFakeAudio({ blocked: setup.soundBlocked ?? false });
  if (setup.soundMissing) vi.stubGlobal('AudioContext', undefined);
  const user = signal<AuthUser | null>(setup.user === undefined ? OWNER : setup.user);
  const error = signal<AuthError | null>(null);
  const auth = {
    initialized: signal(true).asReadonly(),
    busy: signal(false).asReadonly(),
    user: user.asReadonly(),
    error: error.asReadonly(),
    isAuthenticated: () => user() !== null,
    initialize: vi.fn().mockResolvedValue(undefined),
    signIn: vi.fn().mockResolvedValue(undefined),
    signOut: vi.fn().mockResolvedValue(undefined),
    completeSignInCallback: vi.fn<(url: string) => Promise<string>>(),
    completeSignOutCallback: vi.fn().mockResolvedValue(undefined),
  };
  const getMyRestaurants = vi.fn(setup.restaurants);
  const change = <T>(answer: ChangeAnswer = () => of({})) => vi.fn<(request: T) => Observable<unknown>>(answer);
  const restaurantsApi = {
    getMyRestaurants,
    getActiveOrders: vi.fn(setup.orders ?? (() => of<OwnerActiveOrderResponse[]>([]))),
    getMyRestaurant: vi.fn(setup.restaurant ?? (() => of(detailsOf(CAIRO_GRILL)))),
    resumeRestaurant: change<{ restaurantId: number }>(setup.resume),
    pauseRestaurant: change<{ restaurantId: number }>(setup.pause),
    updateOpeningHours: vi.fn(setup.saveHours ?? ((): Observable<OwnedRestaurantDetailsResponse> => EMPTY)),
    updateDescription: vi.fn(setup.saveDescription ?? ((): Observable<OwnedRestaurantDetailsResponse> => EMPTY)),
    getOrderHistory: vi.fn(
      setup.history ??
        ((): Observable<OwnerOrderHistoryResponse> => of({ items: [], page: 1, pageSize: 20, totalCount: 0 })),
    ),
  };
  const ordersApi = {
    acceptOrder: change<{ orderId: number }>(setup.accept),
    startPreparingOrder: change<{ orderId: number }>(setup.startCooking),
    markOrderReady: change<{ orderId: number }>(setup.ready),
    rejectOrder: change<RejectOrderRequestParams>(setup.reject),
    cancelOrder: change<CancelOrderRequestParams>(setup.cancel),
    getOwnedOrder: vi.fn(setup.order ?? ((): Observable<OwnerOrderResponse> => EMPTY)),
  };
  const productsApi = {
    getProducts: vi.fn(setup.products ?? (() => of<ProductResponse[]>([]))),
    markProductUnavailable: change<{ restaurantId: number; productId: number }>(setup.turnOff),
    markProductAvailable: change<{ restaurantId: number; productId: number }>(setup.turnOn),
    addProduct: vi.fn(setup.addDish ?? ((): Observable<ProductResponse> => EMPTY)),
    updateProduct: vi.fn(setup.changeDish ?? ((): Observable<ProductResponse> => EMPTY)),
    removeProduct: change<{ restaurantId: number; productId: number }>(setup.removeDish),
  };
  TestBed.configureTestingModule({
    providers: [
      provideRouter(routes),
      { provide: AuthStore, useValue: auth },
      { provide: AUTH_APP_OPTIONS, useValue: OWNER_AUTH_OPTIONS },
      { provide: RestaurantsApiService, useValue: restaurantsApi },
      { provide: OrdersApiService, useValue: ordersApi },
      { provide: ProductsApiService, useValue: productsApi },
      { provide: OWNER_POLL_INTERVALS, useValue: { ordersPollMs: 10_000, restaurantPollMs: 60_000 } },
      { provide: OWNER_URLS, useValue: { photosBaseUrl: 'https://photos.example.test' } },
    ],
  });
  const router = TestBed.inject(Router);
  const harness = await RouterTestingHarness.create();
  const root = harness.fixture.nativeElement as HTMLElement;

  async function settle(): Promise<void> {
    let stable = false;
    const settled = harness.fixture.whenStable().then(() => (stable = true));
    // Angular plans its next check with a timer, and faked timers stand still. One that is planned while another fires
    // is due a millisecond later.
    if (vi.isFakeTimers()) await vi.advanceTimersByTimeAsync(0);
    while (vi.isFakeTimers() && !stable) await vi.advanceTimersByTimeAsync(1);
    await settled;
    harness.fixture.detectChanges();
  }

  /** A button by its words or its name, on the page or in an open window. */
  function findButton(name: string): HTMLButtonElement | undefined {
    return Array.from(document.querySelectorAll('button')).find(
      (button) => (button.getAttribute('aria-label') ?? button.textContent.trim()).startsWith(name),
    );
  }

  return {
    auth,
    user,
    error,
    getMyRestaurants,
    restaurantsApi,
    ordersApi,
    productsApi,
    audio,
    router,
    root,
    settle,
    findButton,
    heading: () => root.querySelector('h1')?.textContent.trim(),
    dialog: () => document.querySelector<HTMLElement>('[role="dialog"]'),
    navigation: () => root.querySelector('nav[aria-label="Main navigation"]'),
    async goTo(url: string): Promise<void> {
      const opened = harness.navigateByUrl(url);
      await settle();
      await opened;
      await settle();
    },
    async press(name: string): Promise<void> {
      const button = findButton(name);
      if (!button) throw new Error(`there is no button "${name}"`);
      button.click();
      await settle();
    },
  };
}
