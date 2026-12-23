import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import {
  CartApiService,
  CartResponse,
  CatalogApiService,
  MenuResponse,
  RestaurantOpenState,
} from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';

import { RestaurantMenuPage } from './restaurant-menu.page';
import { ProfileStore } from '../../../core/profile/profile.store';
import { AppError, AppErrorCode } from '../../../core/errors/app-error';

describe('RestaurantMenuPage', () => {
  let fixture: ComponentFixture<RestaurantMenuPage>;
  let api: { getRestaurantMenu: ReturnType<typeof vi.fn> };
  let cartApi: { getCart: ReturnType<typeof vi.fn>; addCartItem: ReturnType<typeof vi.fn>; clearCart: ReturnType<typeof vi.fn> };
  let isAuthenticatedSignal: ReturnType<typeof signal<boolean>>;
  let signInSpy: ReturnType<typeof vi.fn>;

  const menuResponse: MenuResponse = {
    restaurantId: 1,
    restaurantName: 'Test Restaurant',
    products: [
      {
        id: 1,
        name: 'Burger',
        description: 'A burger',
        price: { amount: 50, currency: 'EGP' },
        isAvailable: true,
        imageUrl: null,
      },
      {
        id: 2,
        name: 'Pizza',
        description: 'A pizza',
        price: { amount: 75, currency: 'EGP' },
        isAvailable: false,
        imageUrl: null,
      },
    ],
    description: 'Test description',
    imageUrl: null,
    isOpen: true,
    opensAt: '10:00:00',
    closesAt: '23:00:00',
    openState: RestaurantOpenState.Open,
  };

  const emptyCart: CartResponse = {
    id: null,
    customerId: 12,
    restaurantId: null,
    restaurantName: null,
    status: 'Empty',
    items: [],
    total: { amount: 0, currency: 'EGP' },
  };
  const cartWithBurger: CartResponse = {
    ...emptyCart,
    id: 1,
    restaurantId: 1,
    restaurantName: 'Test Restaurant',
    status: 'Active',
    items: [
      {
        productId: 1,
        productName: 'Burger',
        unitPrice: { amount: 50, currency: 'EGP' },
        quantity: 1,
        lineTotal: { amount: 50, currency: 'EGP' },
      },
    ],
    total: { amount: 50, currency: 'EGP' },
  };
  const refusal = (code: AppErrorCode): AppError => ({ status: 409, code, title: 'Refused', isNetworkError: false });

  beforeEach(() => {
    sessionStorage.clear();
    api = { getRestaurantMenu: vi.fn() };
    cartApi = {
      getCart: vi.fn().mockReturnValue(of(emptyCart)),
      addCartItem: vi.fn().mockReturnValue(of(cartWithBurger)),
      clearCart: vi.fn().mockReturnValue(of(null)),
    };
    isAuthenticatedSignal = signal(true);
    signInSpy = vi.fn().mockResolvedValue(undefined);
  });

  const addButton = (): HTMLButtonElement =>
    (fixture.nativeElement as HTMLElement).querySelector('button[aria-label="Add Burger to your tray"]') as HTMLButtonElement;

  function createPage(restaurantId: string) {
    TestBed.configureTestingModule({
      imports: [RestaurantMenuPage],
      providers: [
        provideRouter([]),
        { provide: CatalogApiService, useValue: api },
        { provide: CartApiService, useValue: cartApi },
        {
          provide: ProfileStore,
          useValue: {
            profile: signal(null).asReadonly(),
            ensureLoaded: vi.fn().mockResolvedValue({ kind: 'loaded' }),
          },
        },
        {
          provide: AuthStore,
          useValue: {
            user: signal(null).asReadonly(),
            isAuthenticated: isAuthenticatedSignal.asReadonly(),
            busy: signal(false).asReadonly(),
            initialized: signal(true).asReadonly(),
            signIn: signInSpy,
            signOut: vi.fn().mockResolvedValue(undefined),
          },
        },
      ],
    });

    fixture = TestBed.createComponent(RestaurantMenuPage);
    fixture.componentRef.setInput('restaurantId', restaurantId);
    fixture.detectChanges();
  }

  it('shows loading while menu is loading', () => {
    const subject = new Subject<MenuResponse>();
    api.getRestaurantMenu.mockReturnValue(subject);

    createPage('1');

    expect(fixture.nativeElement.textContent).toContain('Loading the menu');
  });

  it('renders populated menu', async () => {
    api.getRestaurantMenu.mockReturnValue(of(menuResponse));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Test Restaurant');
    expect(fixture.nativeElement.textContent).toContain('Burger');
    expect(fixture.nativeElement.textContent).toContain('Ran out');
  });

  it('shows not-found for invalid restaurant ID', async () => {
    createPage('invalid');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('We can’t find this kitchen');
    expect(api.getRestaurantMenu).not.toHaveBeenCalled();
  });

  it('shows not-found for non-existent restaurant', async () => {
    const error: AppError = { status: 404, code: AppErrorCode.RestaurantNotFound, title: 'Not found', isNetworkError: false };
    api.getRestaurantMenu.mockReturnValue(throwError(() => error));

    createPage('999');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('We can’t find this kitchen');
  });

  it('shows empty state when no products', async () => {
    api.getRestaurantMenu.mockReturnValue(of({ ...menuResponse, restaurantName: 'Empty', products: [] }));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('No dishes yet');
  });

  it('shows retryable error for network failure', async () => {
    const error: AppError = { status: 0, code: AppErrorCode.Unknown, title: 'Network error', isNetworkError: true };
    api.getRestaurantMenu.mockReturnValue(throwError(() => error));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Try again');
  });

  it('sends one of the dish when the customer taps "+"', async () => {
    api.getRestaurantMenu.mockReturnValue(of(menuResponse));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    addButton().click();

    await fixture.whenStable();

    expect(cartApi.addCartItem).toHaveBeenCalledExactlyOnceWith({
      addCartItemRequest: { restaurantId: 1, productId: 1, quantity: 1 },
    });
  });

  it('shows success feedback after a confirmed add', async () => {
    api.getRestaurantMenu.mockReturnValue(of(menuResponse));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    addButton().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('On your tray: 1');
  });

  it('shows success feedback after a cross-restaurant clear-and-add resolution', async () => {
    api.getRestaurantMenu.mockReturnValue(of(menuResponse));
    cartApi.addCartItem.mockReturnValueOnce(throwError(() => refusal(AppErrorCode.CrossRestaurantCart)));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    addButton().click();
    const answer = await vi.waitFor(() => {
      const button = Array.from(document.querySelectorAll('button')).find((b) => b.textContent.includes('Clear Cart & Add'));
      if (!button) throw new Error('the question is not open');
      return button;
    });
    answer.click();
    await vi.waitFor(() => expect(cartApi.addCartItem).toHaveBeenCalledTimes(2));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('On your tray: 1');
  });

  it('does not show success feedback when the addition fails', async () => {
    api.getRestaurantMenu.mockReturnValue(of(menuResponse));
    cartApi.addCartItem.mockReturnValue(throwError(() => refusal(AppErrorCode.ProductUnavailable)));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    addButton().click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).not.toContain('On your tray: 1');
  });

  it('starts authentication when an anonymous customer adds to cart', async () => {
    api.getRestaurantMenu.mockReturnValue(of(menuResponse));
    isAuthenticatedSignal.set(false);

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    addButton().click();
    await fixture.whenStable();

    expect(signInSpy).toHaveBeenCalled();
  });

  it('has no add control for a dish that ran out', async () => {
    api.getRestaurantMenu.mockReturnValue(of(menuResponse));

    createPage('1');
    await fixture.whenStable();
    fixture.detectChanges();

    const pizza = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('article')).find((card) =>
      card.textContent.includes('Pizza'),
    );
    expect(pizza?.textContent).toContain('Ran out');
    expect(pizza?.querySelector('button')).toBeNull();
  });
});
