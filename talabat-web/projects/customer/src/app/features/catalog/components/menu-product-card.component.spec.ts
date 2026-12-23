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
    expect(fixture.nativeElement.textContent).toContain('25.50');
  });

  it('emits cart entry request when available product is clicked', () => {
    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    button.click();

    expect(emitted).toEqual([{ restaurantId: 42, productId: 1 }]);
  });

  it('disables button for unavailable products', () => {
    fixture.componentRef.setInput('product', { ...product, isAvailable: false });
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Unavailable');
  });

  it('does not emit for unavailable products', () => {
    fixture.componentRef.setInput('product', { ...product, isAvailable: false });
    fixture.detectChanges();

    const button = fixture.nativeElement.querySelector('button') as HTMLButtonElement;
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
    expect(host.querySelector('svg')).toBeNull();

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

  it('menu product card add-to-cart action is a 42px target and never covered by the cart entry bar', () => {
    const host = fixture.nativeElement as HTMLElement;
    const action = host.querySelector('[data-add-to-cart] button') as HTMLButtonElement;
    expect(action).toBeTruthy();
    expect(action.textContent).toContain('Add to cart');
    expect(action.classList.contains('tal-button--size-lg')).toBe(true);

    // The size comes from tokens: lg (3.375rem = 54px, ADR-0003) is above the 42px customer touch target.
    // The Customer ships its own stylesheet plus the shared-ui primitives sheet it imports (design D5).
    const css = ['projects/customer/src/styles.css', 'projects/shared-ui/src/styles/primitives.css']
      .map((path) => readFileSync(join(process.cwd(), path), 'utf8'))
      .join('\n')
      .replace(/\s+/g, ' ');
    const ruleBody = (selector: string): string => {
      const start = css.indexOf(`${selector} {`);
      expect(start, `no "${selector}" rule in styles.css`).toBeGreaterThanOrEqual(0);
      return css.slice(start, css.indexOf('}', start));
    };
    expect(css).toContain('--tal-touch-target: 42px;');
    expect(ruleBody('.tal-button')).toContain('min-height: var(--tal-touch-target);');
    // The large size is app-set since the Delivery skin (DESIGN.md 8.1); the Customer sets 54px.
    expect(css).toContain('--tal-touch-target-lg: 3.375rem;');
    expect(ruleBody('.tal-button--size-lg')).toContain('min-height: var(--tal-touch-target-lg);');

    // The action stays in normal flow, so the shell's reserved bottom space (test 21) keeps it
    // clear of the fixed cart entry bar: nothing in the card is fixed or sticky.
    for (const element of Array.from(host.querySelectorAll<HTMLElement>('*'))) {
      expect(element.classList.contains('fixed')).toBe(false);
      expect(element.classList.contains('sticky')).toBe(false);
    }
  });
});
