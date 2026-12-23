import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';
import { AuthStore } from '@talabat/core-auth';
import { CartStore } from '../features/cart/cart.store';
import { ProfileStore } from '../core/profile/profile.store';

import { CustomerShellComponent } from './customer-shell.component';

@Component({ template: '' })
class BlankPage {}

describe('CustomerShellComponent', () => {
  let fixture: ComponentFixture<CustomerShellComponent>;
  let wide: BehaviorSubject<{ readonly matches: boolean }>;

  beforeEach(async () => {
    wide = new BehaviorSubject<{ readonly matches: boolean }>({ matches: false });
    await TestBed.configureTestingModule({
      imports: [CustomerShellComponent],
      providers: [
        provideRouter([
          { path: 'restaurants', component: BlankPage },
          { path: 'cart', component: BlankPage },
          { path: 'orders/:orderId', component: BlankPage },
        ]),
        { provide: BreakpointObserver, useValue: { observe: () => wide.asObservable() } },
        {
          provide: AuthStore,
          useValue: {
            user: signal(null).asReadonly(),
            isAuthenticated: signal(false).asReadonly(),
            busy: signal(false).asReadonly(),
            initialized: signal(true).asReadonly(),
            signIn: vi.fn().mockResolvedValue(undefined),
            signOut: vi.fn().mockResolvedValue(undefined),
          },
        },
        {
          provide: CartStore,
          useValue: { totalItemCount: signal(0).asReadonly() },
        },
        ProfileStore,
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerShellComponent);
    fixture.detectChanges();
  });

  it('shows Market, Orders and You once: as tabs below the page on a phone, in the header on a wide screen', () => {
    const host = fixture.nativeElement as HTMLElement;
    for (const matches of [false, true]) {
      wide.next({ matches });
      fixture.detectChanges();

      const navigation = Array.from(host.querySelectorAll('nav[aria-label="Main navigation"]'));
      expect(navigation).toHaveLength(1);
      expect(Array.from(navigation[0]?.querySelectorAll('a') ?? []).map((link) => link.textContent.trim())).toEqual([
        'Market',
        'Orders',
        'You',
      ]);
      expect(navigation[0]?.closest('tal-header') !== null).toBe(matches);
    }
  });

  it('marks the current tab, also on a page below it', async () => {
    const current = (): string[] =>
      Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('nav a[aria-current="page"]')).map((link) =>
        link.textContent.trim(),
      );

    await TestBed.inject(Router).navigateByUrl('/restaurants');
    await fixture.whenStable();
    expect(current()).toEqual(['Market']);

    await TestBed.inject(Router).navigateByUrl('/orders/35');
    await fixture.whenStable();
    expect(current()).toEqual(['Orders']);
  });

  it('renders a single main landmark with the skip link target', () => {
    const main = fixture.nativeElement.querySelector('main') as HTMLElement;
    expect(main).toBeTruthy();
    expect(main.getAttribute('id')).toBe('main-content');
  });

  it('renders a skip link pointing at the main landmark', () => {
    const skipLink = fixture.nativeElement.querySelector('a[href="#main-content"]') as HTMLAnchorElement;
    expect(skipLink).toBeTruthy();
  });

  it('includes the header and persistent cart entry', () => {
    expect(fixture.nativeElement.querySelector('tal-header')).toBeTruthy();
    const cartLink = fixture.nativeElement.querySelector('tal-cart-entry-bar a') as HTMLAnchorElement;
    expect(cartLink).toBeTruthy();
    expect(cartLink.getAttribute('href')).toBe('/cart');
  });

  it('customer shell reserves bottom space equal to the cart entry bar so no action is covered', async () => {
    const main = (): HTMLElement => (fixture.nativeElement as HTMLElement).querySelector('main') as HTMLElement;
    const entry = (): HTMLElement | null =>
      (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('tal-cart-entry-bar a');

    // While the entry is shown, main reserves its space; while it is hidden, nothing is reserved.
    await TestBed.inject(Router).navigateByUrl('/restaurants');
    fixture.detectChanges();
    expect(entry()?.classList.contains('tal-cart-entry')).toBe(true);
    expect(main().getAttribute('data-cart-entry')).toBe('shown');

    await TestBed.inject(Router).navigateByUrl('/cart');
    fixture.detectChanges();
    expect(entry()).toBeNull();
    expect(main().hasAttribute('data-cart-entry')).toBe(false);

    // The reserved space is derived from the same tokens that size and place the entry.
    const css = readFileSync(join(process.cwd(), 'projects/customer/src/styles.css'), 'utf8').replace(/\s+/g, ' ');
    const ruleBody = (selector: string): string => {
      const start = css.indexOf(`${selector} {`);
      expect(start, `no "${selector}" rule in styles.css`).toBeGreaterThanOrEqual(0);
      return css.slice(start, css.indexOf('}', start));
    };

    expect(css).toContain(
      '--tal-cart-entry-space: calc(var(--tal-cart-entry-size) + 2 * var(--tal-cart-entry-offset) + env(safe-area-inset-bottom));',
    );
    expect(ruleBody('.tal-cart-entry')).toContain('block-size: var(--tal-cart-entry-size);');
    expect(ruleBody('.tal-cart-entry')).toContain(
      'inset-block-end: calc(var(--tal-cart-entry-offset) + env(safe-area-inset-bottom));',
    );
    expect(ruleBody("main[data-cart-entry='shown']")).toContain('padding-block-end: var(--tal-cart-entry-space);');
  });
});
