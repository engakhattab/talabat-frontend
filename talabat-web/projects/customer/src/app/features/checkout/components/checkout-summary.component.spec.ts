import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { CartLineItemDto } from '@talabat/api-customer';

import { CartStore } from '../../../core/cart/cart.store';
import { CheckoutSummaryComponent } from './checkout-summary.component';

describe('CheckoutSummaryComponent', () => {
  let fixture: ComponentFixture<CheckoutSummaryComponent>;

  const money = (amount: number) => ({ amount, currency: 'EGP' });

  const items: CartLineItemDto[] = [
    { productId: 101, productName: 'Super Chicken Burger', unitPrice: money(150), quantity: 2, lineTotal: money(300) },
    { productId: 102, productName: 'Fries', unitPrice: money(50), quantity: 1, lineTotal: money(50) },
  ];

  const createFixture = (): ComponentFixture<CheckoutSummaryComponent> => {
    TestBed.configureTestingModule({
      imports: [CheckoutSummaryComponent],
      providers: [
        {
          provide: CartStore,
          useValue: {
            items: signal(items).asReadonly(),
            total: signal(money(350)).asReadonly(),
            totalItemCount: signal(3).asReadonly(),
          },
        },
      ],
    });

    const created = TestBed.createComponent(CheckoutSummaryComponent);
    created.detectChanges();
    return created;
  };

  it('renders the server-authoritative line items with quantity and unit price', () => {
    fixture = createFixture();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Super Chicken Burger');
    expect(text).toContain('2 × EGP\u00A0150');
    expect(text).toContain('Fries');
    expect(text).toContain('1 × EGP\u00A050');
  });

  it('renders each line total from the cart', () => {
    fixture = createFixture();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('EGP\u00A0300');
    expect(text).toContain('EGP\u00A050');
  });

  it('renders the server grand total from the cart', () => {
    fixture = createFixture();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('EGP\u00A0350');
  });

  it('displays the Cash on Delivery payment method badge', () => {
    fixture = createFixture();

    expect(fixture.nativeElement.textContent).toContain('Cash on Delivery');
  });

  describe('cart and checkout polish (T8)', () => {
    const render = (lines: CartLineItemDto[]): ComponentFixture<CheckoutSummaryComponent> => {
      TestBed.configureTestingModule({
        imports: [CheckoutSummaryComponent],
        providers: [
          {
            provide: CartStore,
            useValue: {
              items: signal(lines).asReadonly(),
              total: signal(money(350)).asReadonly(),
              totalItemCount: signal(lines.reduce((sum, line) => sum + line.quantity, 0)).asReadonly(),
            },
          },
        ],
      });
      const created = TestBed.createComponent(CheckoutSummaryComponent);
      created.detectChanges();
      return created;
    };

    it('item count reads "1 item" and "2 items"', () => {
      fixture = render([{ productId: 102, productName: 'Fries', unitPrice: money(50), quantity: 1, lineTotal: money(50) }]);
      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('1 item');
      expect(text).not.toContain('1 items');

      TestBed.resetTestingModule();
      fixture = render([{ productId: 101, productName: 'Super Chicken Burger', unitPrice: money(150), quantity: 2, lineTotal: money(300) }]);
      expect(fixture.nativeElement.textContent).toContain('2 items');
    });

    it('every money value uses the Money pipe in one format', () => {
      fixture = render(items);
      const text = fixture.nativeElement.textContent as string;
      expect(text).toContain('EGP 150');
      expect(text).toContain('EGP 300');
      expect(text).toContain('EGP 350');
      expect(text).not.toMatch(/EGP(?! \d)/);
      expect(text).not.toContain('.00');
    });
  });
});
