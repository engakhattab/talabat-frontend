import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';

import {
  CheckoutApiService,
  CustomerOrderStatus,
  OrderDetailResponse,
  OrdersApiService,
} from '@talabat/api-customer';
import { APP_CONFIG, AppConfig } from '@talabat/core-config';

import { CUSTOMER_POLL_INTERVALS, CustomerPollIntervals } from './core/config/customer-poll-intervals';
import { ProfileStore } from './core/profile/profile.store';
import { CartStore } from './features/cart/cart.store';
import { CheckoutStore } from './features/checkout/checkout.store';
import { OrderDetailsPage } from './features/orders/pages/order-details.page';

/** Spans checkout and order details, so it lives at the app level (features never import each other). */
describe('order placement (T8)', () => {
  const pollIntervals: CustomerPollIntervals = { orderStatusPollMs: 10000, orderListPollMs: 20000 };
  const config: AppConfig = {
    identityAuthority: 'https://identity.example.test',
    apiBaseUrl: 'https://api.example.test',
    clientId: 'customer-spa',
    scopes: 'openid profile',
  };

  const money = (amount: number) => ({ amount, currency: 'EGP' });

  const placedOrder: OrderDetailResponse = {
    id: 1042,
    customerId: 12,
    restaurantId: 5,
    restaurantName: 'Koshary Corner',
    status: CustomerOrderStatus.Placed,
    deliveryAgentAssigned: false,
    cancelledBy: null,
    reasonCode: null,
    placedAt: '2026-08-06T14:30:00Z',
    deliveryAddress: { street: '10 Talaat Harb', buildingNumber: '12', floor: '3', city: 'Cairo' },
    items: [{ productName: 'Fries', unitPrice: money(50), quantity: 1, lineTotal: money(50), productId: 102 }],
    total: money(50),
    timeline: {
      acceptedAt: null,
      preparingAt: null,
      readyAt: null,
      onTheWayAt: null,
      deliveredAt: null,
      endedAt: null,
    },
    deliveryAgentFirstName: null,
  };

  const ordersApi = { getOrderDetails: vi.fn(), cancelOrder: vi.fn() };
  const checkoutApi = { checkout: vi.fn() };

  beforeEach(() => {
    ordersApi.getOrderDetails.mockReset().mockReturnValue(of(placedOrder));
    checkoutApi.checkout.mockReset().mockReturnValue(of({ orderId: 1042 }));

    TestBed.configureTestingModule({
      providers: [
        provideRouter(
          [{ path: 'orders/:orderId', component: OrderDetailsPage }],
          withComponentInputBinding(),
        ),
        { provide: APP_CONFIG, useValue: config },
        { provide: CUSTOMER_POLL_INTERVALS, useValue: pollIntervals },
        { provide: OrdersApiService, useValue: ordersApi },
        { provide: CheckoutApiService, useValue: checkoutApi },
        {
          provide: CartStore,
          useValue: { isEmpty: signal(false).asReadonly(), applyEmptyCart: vi.fn(), loadCart: vi.fn() },
        },
        {
          provide: ProfileStore,
          useValue: {
            profile: signal({
              id: 12,
              fullName: 'Test User',
              age: 25,
              phoneNumber: null,
              addresses: [{ id: 1, street: '10 Talaat Harb', buildingNumber: '12', floor: '3', city: 'Cairo', isDefault: true }],
            }).asReadonly(),
          },
        },
      ],
    });
  });

  it('placing an order shows the success moment and links to the order details', async () => {
    const harness = await RouterTestingHarness.create();

    await TestBed.inject(CheckoutStore).submitOrder();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/orders/1042'));
    harness.detectChanges();
    await harness.fixture.whenStable();
    harness.detectChanges();

    const status = harness.routeNativeElement?.querySelector('[data-testid="order-placed"]');
    expect(status?.textContent).toContain('Order placed');
    expect(status?.getAttribute('role')).toBe('status');
  });
});
