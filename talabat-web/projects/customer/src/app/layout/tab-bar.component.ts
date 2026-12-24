import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { ActiveOrdersStore } from '../core/orders/active-orders.store';
import { MAIN_LINKS } from './main-links';

/** The phone's navigation (DESIGN.md §5.4). The current tab is darker, bolder and announced, never only a colour. */
@Component({
  selector: 'tal-tab-bar',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)]" aria-label="Main navigation">
      <ul class="m-0 grid list-none grid-cols-3 p-0" role="list">
        @for (link of links; track link.path) {
          <li>
            <a
              class="m-1.5 flex min-h-[calc(var(--tal-tab-bar-size)-0.75rem)] flex-col items-center justify-center gap-0.5 rounded-tal-sm text-xs no-underline"
              [routerLink]="link.path"
              routerLinkActive
              #active="routerLinkActive"
              ariaCurrentWhenActive="page"
              [class]="active.isActive ? 'font-bold text-ink' : 'font-medium text-muted-ink hover:text-ink'"
            >
              <span class="relative">
                <svg
                  class="size-6"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path [attr.d]="link.icon"></path>
                </svg>
                @if (link.path === '/orders' && activeOrders().length > 0) {
                  <span
                    class="absolute -end-1.5 -top-0.5 size-3 rounded-full bg-saffron ring-2 ring-canvas"
                    data-testid="orders-dot"
                    aria-hidden="true"
                  ></span>
                }
              </span>
              {{ link.label }}
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class TabBarComponent {
  protected readonly links = MAIN_LINKS;
  /** The dot on Orders. The strip and the list say the same in words. */
  protected readonly activeOrders = inject(ActiveOrdersStore).orders;
}
