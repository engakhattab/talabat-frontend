import { Component, computed } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { forgetAbandonedDish } from '../core/cart-entry/forget-abandoned-dish';
import { HeaderComponent } from './header.component';
import { injectPageScene } from './page-scene';
import { TabBarComponent } from './tab-bar.component';
import { injectWideLayout } from './wide-layout';

/**
 * The Customer shell (DESIGN.md §5.4): the header, the page and, on a phone, the tabs. The bottom area is sticky and in
 * the normal flow, so it takes its own height and never covers the end of a page. The order strip (T5) goes into it,
 * above the tabs. A kitchen on a phone has its own bar there instead of the tabs, and a way back on top (board 60).
 */
@Component({
  selector: 'tal-customer-shell',
  imports: [HeaderComponent, RouterOutlet, TabBarComponent],
  template: `
    <div class="relative flex min-h-dvh flex-col">
      <a href="#main-content" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:start-2 focus:top-2 focus:rounded-tal-sm focus:bg-action focus:px-3 focus:py-2 focus:text-white">
        Skip to main content
      </a>
      <tal-header [scene]="scene()" />
      <main
        id="main-content"
        [class]="scene() ? 'flex w-full flex-1 flex-col' : 'mx-auto w-full max-w-6xl flex-1 px-5 py-6 md:py-8'"
      >
        <router-outlet />
      </main>
      @if (showTabs()) {
        <div class="sticky bottom-0 z-30">
          <tal-tab-bar />
        </div>
      }
    </div>
  `,
})
export class CustomerShellComponent {
  private readonly isWide = injectWideLayout();
  protected readonly scene = injectPageScene();
  protected readonly showTabs = computed(() => !this.isWide() && this.scene() !== 'kitchen');

  constructor() {
    forgetAbandonedDish();
  }
}
