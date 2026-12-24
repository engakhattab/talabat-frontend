import { Component, computed, input } from '@angular/core';
import { OrderDetailResponse } from '@talabat/api-customer';
import { OrderRingComponent, TicketComponent } from '@talabat/shared-ui';
import { MoneyPipe } from '@talabat/shared-util';
import { RouterLink } from '@angular/router';

import { doorOf, placeOf } from '../../../core/delivery-address/address-copy';
import { agentName } from '../../../core/orders/agent-name';
import { orderDay } from '../copy/order-day';
import { orderHour } from '../copy/order-hour';
import { OrderAgainComponent } from './order-again.component';
import { OrderLinesComponent } from './order-lines.component';

/** An order that was delivered some time ago (board 63): one ticket, all of it as the API sent it. */
@Component({
  selector: 'tal-order-receipt',
  imports: [MoneyPipe, OrderAgainComponent, OrderLinesComponent, OrderRingComponent, RouterLink, TicketComponent],
  host: { class: 'flex flex-1 flex-col bg-soft pt-[env(safe-area-inset-top)]' },
  template: `
    <div class="mx-auto w-full max-w-xl flex-1 px-4 pb-7 md:pt-6">
      <div class="flex min-h-14 items-center gap-1.5">
        <a
          class="-ms-1.5 grid size-11 flex-none place-items-center rounded-tal-sm text-ink no-underline hover:bg-line"
          routerLink="/orders"
          aria-label="Back to your orders"
        >
          <svg
            class="tal-icon-directional size-6"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m15 5-7 7 7 7"></path>
          </svg>
        </a>
        <h1 tabindex="-1" class="tal-display m-0 text-[1.8125rem] outline-none">Receipt</h1>
      </div>

      <tal-ticket class="mt-3 block" behind="soft">
        <div class="mb-4 flex items-start justify-between gap-3">
          <div class="min-w-0">
            <h2 class="tal-display m-0 text-[1.625rem] break-words">{{ order().restaurantName }}</h2>
            <p class="m-0 text-[0.8125rem] text-muted-ink">Order #{{ order().id }} · {{ placed() }}</p>
          </div>
          <tal-order-ring [filled]="4" [size]="54" label="Delivered" />
        </div>
        <tal-order-lines [items]="order().items" />

        <div ticket-stub>
          <p class="m-0 flex flex-wrap items-baseline justify-between gap-x-4 border-b border-line pb-3">
            <span class="text-[1.0625rem] font-bold">You paid in cash</span>
            <span class="ms-auto text-[1.375rem] font-bold">&ngsp;{{ order().total | talMoney }}</span>
          </p>
          <p class="m-0 mt-3 flex items-start gap-3">
            <svg
              class="size-5.5 flex-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"></path>
            </svg>
            <span class="min-w-0 break-words"><bdi>{{ door() }}</bdi>, <bdi>{{ place() }}</bdi></span>
          </p>
          @if (brought(); as words) {
            <p class="m-0 mt-2.5 flex items-start gap-3">
              <svg
                class="size-5.5 flex-none"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2.2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path d="m5 12.5 4.5 4.5L19 7.5"></path>
              </svg>
              <span class="min-w-0 break-words">{{ words }}</span>
            </p>
          }
        </div>
      </tal-ticket>
    </div>

    <div class="border-t border-line bg-canvas pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
      <tal-order-again class="mx-auto w-full max-w-xl px-4" [order]="order()" />
    </div>
  `,
})
export class OrderReceiptComponent {
  readonly order = input.required<OrderDetailResponse>();

  protected readonly placed = computed(() => `${orderDay(this.order().placedAt)}, ${orderHour(this.order().placedAt)}`);
  protected readonly door = computed(() => doorOf(this.order().deliveryAddress));
  protected readonly place = computed(() => placeOf(this.order().deliveryAddress));
  /** Nothing without a time: nobody guesses when it came. */
  protected readonly brought = computed(() => {
    const at = this.order().timeline.deliveredAt;
    return at && `${agentName(this.order()) ?? 'Your agent'} brought it at ${orderHour(at)}`;
  });
}
