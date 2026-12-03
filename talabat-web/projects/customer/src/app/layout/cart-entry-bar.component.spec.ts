import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { DialogService } from '@talabat/shared-ui';
import { CartStore } from '../features/cart/cart.store';

import { CartEntryBarComponent } from './cart-entry-bar.component';

@Component({ template: '' })
class BlankPage {}

@Component({ template: '<h2>Any dialog</h2>' })
class AnyDialog {}

describe('CartEntryBarComponent', () => {
  let fixture: ComponentFixture<CartEntryBarComponent>;
  let itemCountSignal: ReturnType<typeof signal<number>>;

  beforeEach(async () => {
    itemCountSignal = signal(0);

    await TestBed.configureTestingModule({
      imports: [CartEntryBarComponent],
      providers: [
        provideRouter([
          { path: 'restaurants', component: BlankPage },
          { path: 'restaurants/:restaurantId', component: BlankPage },
          { path: 'cart', component: BlankPage },
          { path: 'checkout', component: BlankPage },
          { path: 'checkout/review', component: BlankPage },
        ]),
        {
          provide: CartStore,
          useValue: { totalItemCount: itemCountSignal.asReadonly() },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CartEntryBarComponent);
    fixture.detectChanges();
  });

  it('renders an absolute link to the cart page', () => {
    const link = fixture.nativeElement.querySelector('a') as HTMLAnchorElement;
    expect(link).toBeTruthy();
    expect(link.getAttribute('href')).toBe('/cart');
  });

  it('hides the badge when the cart is empty', () => {
    expect(fixture.nativeElement.textContent).not.toMatch(/\d/);
  });

  it('shows the item count reactively', () => {
    itemCountSignal.set(3);
    fixture.detectChanges();

    const badge = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('span'),
    ).find((el: Element) => el.textContent?.trim() === '3');
    expect(badge).toBeTruthy();
  });

  it('cart entry bar is hidden on cart and checkout routes and while a dialog is open', async () => {
    const router = TestBed.inject(Router);
    const cartLink = (): HTMLAnchorElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a[href="/cart"]');
    const visitAndRender = async (url: string): Promise<void> => {
      await router.navigateByUrl(url);
      fixture.detectChanges();
    };

    await visitAndRender('/restaurants');
    expect(cartLink()).not.toBeNull();

    await visitAndRender('/cart');
    expect(cartLink()).toBeNull();

    await visitAndRender('/checkout');
    expect(cartLink()).toBeNull();

    await visitAndRender('/checkout/review?step=1');
    expect(cartLink()).toBeNull();

    await visitAndRender('/restaurants/7');
    expect(cartLink()).not.toBeNull();

    const dialogRef = TestBed.inject(DialogService).openModal(AnyDialog, { ariaLabel: 'Any dialog' });
    fixture.detectChanges();
    expect(cartLink()).toBeNull();

    dialogRef.close();
    fixture.detectChanges();
    expect(cartLink()).not.toBeNull();
  });
});
