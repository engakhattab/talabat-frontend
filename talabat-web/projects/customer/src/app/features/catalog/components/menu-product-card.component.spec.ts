import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ComponentFixture, TestBed } from '@angular/core/testing';
import { MenuProductDto } from '@talabat/api-customer';

import { CartEntryRequest } from '../../../core/cart-entry/cart-entry-request';
import { MenuProductCardComponent } from './menu-product-card.component';

describe('MenuProductCardComponent', () => {
  let component: MenuProductCardComponent;
  let fixture: ComponentFixture<MenuProductCardComponent>;
  let emitted: CartEntryRequest[];

  const product: MenuProductDto = {
    id: 1,
    name: 'Test Burger',
    description: 'A delicious burger',
    price: { amount: 25.5, currency: 'EGP' },
    isAvailable: true,
    imageUrl: null,
  };

  beforeEach(async () => {
    emitted = [];

    await TestBed.configureTestingModule({
      imports: [MenuProductCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(MenuProductCardComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('product', product);
    fixture.componentRef.setInput('restaurantId', 42);
    component.cartEntry.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
  });

  it('renders product name, description, and price', () => {
    expect(fixture.nativeElement.textContent).toContain('Test Burger');
    expect(fixture.nativeElement.textContent).toContain('A delicious burger');
    expect(fixture.nativeElement.textContent).toContain('EGP\u00A025.50');
  });

  it('emits cart entry request when available product is clicked', () => {
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();

    expect(emitted).toEqual([{ restaurantId: 42, productId: 1 }]);
  });

  it('has no button for a dish that ran out, only the words', () => {
    fixture.componentRef.setInput('product', { ...product, isAvailable: false });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Ran out');
  });

  it('does not emit while the kitchen takes no orders', () => {
    fixture.componentRef.setInput('orderable', false);
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    button.click();

    expect(emitted).toHaveLength(0);
  });

  it('menu product card renders the product image, or the placeholder when imageUrl is null', () => {
    const host = fixture.nativeElement as HTMLElement;

    // null imageUrl: sand placeholder, no icon, no <img>.
    const placeholder = host.querySelector('[data-image-placeholder]');
    expect(host.querySelector('img')).toBeNull();
    expect(placeholder).toBeTruthy();
    expect(placeholder?.classList.contains('bg-soft')).toBe(true);
    expect(placeholder?.querySelector('svg')).toBeNull();

    // An imageUrl from the API: rendered as-is and decorative (the name is the heading).
    const imageUrl = 'https://api.example.test/images/products/burger.webp';
    fixture.componentRef.setInput('product', { ...product, imageUrl });
    fixture.detectChanges();

    const image = host.querySelector('img') as HTMLImageElement;
    expect(image).toBeTruthy();
    expect(image.getAttribute('src')).toBe(imageUrl);
    expect(image.getAttribute('alt')).toBe('');
    expect(host.querySelector('[data-image-placeholder]')).toBeNull();
    expect(host.querySelector('h3')?.textContent?.trim()).toBe(product.name);
  });

  it('has a 42px "+" in the normal flow, so the bar at the end of the page never covers it', () => {
    const host = fixture.nativeElement as HTMLElement;
    const action = host.querySelector('[data-add-to-cart] button') as HTMLButtonElement;
    expect(action.getAttribute('aria-label')).toBe('Add Test Burger to your tray');

    // The size is the app's touch target token (DESIGN.md §5.3): 42px in the Customer app.
    expect(action.classList.contains('size-(--tal-touch-target)')).toBe(true);
    const css = readFileSync(join(process.cwd(), 'projects/customer/src/styles.css'), 'utf8');
    expect(css).toContain('--tal-touch-target: 42px;');
    // The main button's size is the app's too (DESIGN.md §5.3): 54px.
    expect(css).toContain('--tal-touch-target-lg: 3.375rem;');

    for (const element of Array.from(host.querySelectorAll<HTMLElement>('*'))) {
      expect(element.classList.contains('fixed')).toBe(false);
      expect(element.classList.contains('sticky')).toBe(false);
    }
  });
});
