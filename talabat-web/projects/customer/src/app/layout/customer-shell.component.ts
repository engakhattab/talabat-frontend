import { DOCUMENT } from '@angular/common';
import { Component, afterRenderEffect, computed, inject } from '@angular/core';
import { Router, RouterOutlet, isActive } from '@angular/router';

import { ActiveOrdersStore } from '../core/orders/active-orders.store';
import { forgetAbandonedDish } from '../core/cart-entry/forget-abandoned-dish';
import { settleUnansweredOrder } from '../core/placed-order/settle-unanswered-order';
import { injectWideLayout } from '../core/viewport/wide-layout';
import { TrayColumnComponent } from '../features/tray/tray-column.component';
import { closeDialogsAfterSession } from './close-dialogs-after-session';
import { HeaderComponent } from './header.component';
import { OrderStripComponent } from './order-strip.component';
import { injectPageScene } from './page-scene';
import { TabBarComponent } from './tab-bar.component';
import { injectTrayColumn } from './tray-column-room';

/**
 * The Customer shell (DESIGN.md §5.4): the header, the page and, on a phone, the tabs. The bottom area is sticky and in
 * the normal flow, so it takes its own height and never covers the end of a page. The live order rides in it,
 * above the tabs, except on the Orders page, which shows it already. A kitchen and the tray on a phone have their own bar there instead of the tabs, and a way back on top
 * (boards 60 and 61). One order fills a phone too, with a way back to the others (board 62). From 1280px the tray can stand beside the page (board 65); its code loads with it.
 */
@Component({
  selector: 'tal-customer-shell',
  imports: [HeaderComponent, OrderStripComponent, RouterOutlet, TabBarComponent, TrayColumnComponent],
  template: `
    <div class="relative flex min-h-dvh flex-col" [class.tal-beside-tray]="hasTrayColumn()">
      <a href="#main-content" class="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:start-2 focus:top-2 focus:rounded-tal-sm focus:bg-action focus:px-3 focus:py-2 focus:text-white">
        Skip to main content
      </a>
      @if (isWide() || !hasOwnTopRow()) {
        <tal-header [scene]="scene()" [besideTray]="hasTrayColumn()" />
      }
      <div class="flex flex-1">
        <main
          id="main-content"
          tabindex="-1"
          class="min-w-0 outline-none"
          [class]="scene() ? 'flex w-full flex-1 flex-col' : 'mx-auto w-full max-w-6xl flex-1 px-5 py-6 md:py-8'"
        >
          <router-outlet />
        </main>
        @if (hasTrayColumn()) {
          <aside class="w-88 flex-none border-s border-line bg-soft" aria-label="Your tray">
            <!-- As high as the window below the header, with its own scrolling: the button at its end is always in reach. -->
            <div class="sticky top-0 flex h-[calc(100dvh-4.0625rem)] flex-col overflow-y-auto">
              @defer (on immediate) {
                <tal-tray-column />
              } @placeholder {
                <span class="tal-visually-hidden">Loading your tray</span>
              } @error {
                <p class="p-5">
                  <a class="font-semibold text-hibiscus" href="/cart">Open your tray</a>
                </p>
              }
            </div>
          </aside>
        }
      </div>
      @if (showTabs()) {
        <div class="sticky bottom-0 z-30">
          @if (showStrip()) {
            @defer (on immediate) {
              <tal-order-strip />
            }
          }
          <tal-tab-bar />
        </div>
      }
    </div>
  `,
})
export class CustomerShellComponent {
  private readonly document = inject(DOCUMENT);
  protected readonly isWide = injectWideLayout();
  protected readonly scene = injectPageScene();
  protected readonly hasTrayColumn = injectTrayColumn(this.scene);
  protected readonly hasOwnTopRow = computed(() => this.scene() === 'tray' || this.scene() === 'order');
  protected readonly showTabs = computed(() => !this.isWide() && !this.hasOwnTopRow() && this.scene() !== 'kitchen');

  private readonly customerId = inject(ActiveOrdersStore).customerId;
  private readonly isOnOrders = isActive('/orders', inject(Router), { paths: 'subset', queryParams: 'ignored', matrixParams: 'ignored', fragment: 'ignored' });
  protected readonly showStrip = computed(() => this.customerId() !== null && !this.isOnOrders());

  constructor() {
    forgetAbandonedDish();
    settleUnansweredOrder();
    closeDialogsAfterSession();

    // The last dish went off, and the column with it: the keyboard goes on in the page.
    let hadColumn = false;
    afterRenderEffect(() => {
      const hasColumn = this.hasTrayColumn();
      if (hadColumn && !hasColumn && this.document.activeElement === this.document.body) {
        this.document.getElementById('main-content')?.focus({ preventScroll: true });
      }
      hadColumn = hasColumn;
    });
  }
}
