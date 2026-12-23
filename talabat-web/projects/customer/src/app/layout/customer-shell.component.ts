import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { CartEntryBarComponent } from './cart-entry-bar.component';
import { CartEntryBarStore } from './cart-entry-bar.store';
import { HeaderComponent } from './header.component';
import { TabBarComponent } from './tab-bar.component';
import { injectWideLayout } from './wide-layout';

/**
 * The Customer shell (DESIGN.md §5.4): the header, the page and, on a phone, the tabs. The bottom area is sticky and in
 * the normal flow, so it takes its own height and never covers the end of a page. The order strip (T5) goes into it,
 * above the tabs.
 */
@Component({
  selector: 'tal-customer-shell',
  imports: [CartEntryBarComponent, HeaderComponent, RouterOutlet, TabBarComponent],
  template: `
    <div class="flex min-h-dvh flex-col">
      <a href="#main-content" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:start-2 focus:top-2 focus:rounded-tal-sm focus:bg-action focus:px-3 focus:py-2 focus:text-white">
        Skip to main content
      </a>
      <tal-header />
      <main
        id="main-content"
        class="mx-auto w-full max-w-6xl flex-1 px-5 py-6 md:py-8"
        [attr.data-cart-entry]="cartEntry.visible() ? 'shown' : null"
      >
        <router-outlet />
      </main>
      <tal-cart-entry-bar />
      @if (!isWide()) {
        <div class="sticky bottom-0 z-30">
          <tal-tab-bar />
        </div>
      }
    </div>
  `,
})
export class CustomerShellComponent {
  protected readonly cartEntry = inject(CartEntryBarStore);
  protected readonly isWide = injectWideLayout();
}
