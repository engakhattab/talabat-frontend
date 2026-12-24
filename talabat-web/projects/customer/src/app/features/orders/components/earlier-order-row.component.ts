import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrderSummaryDto } from '@talabat/api-customer';
import { OrderRingComponent } from '@talabat/shared-ui';
import { MoneyPipe } from '@talabat/shared-util';

import { canOrderAgain } from '../../../core/order-again/can-order-again';
import { OrderAgainStore } from '../../../core/order-again/order-again.store';
import { orderStage } from '../../../core/orders/order-stage';
import { orderDay } from '../copy/order-dates';
import { orderOutcomeCopy } from '../copy/order-outcome-copy';

/** An order that is over (board 63). The whole row leads to its page, except "Order again". */
@Component({
  selector: 'tal-earlier-order-row',
  imports: [MoneyPipe, OrderRingComponent, RouterLink],
  host: { class: 'block' },
  template: `
    <div class="relative rounded-tal-lg bg-canvas px-4 py-3 shadow-tal-sm hover:shadow-tal-md">
      <div class="flex min-h-13 items-center gap-3.5">
        <tal-order-ring [filled]="stage().segments" [state]="stage().ring" [size]="40" />
        <a
          class="min-w-0 flex-1 break-words text-ink no-underline after:absolute after:inset-0 after:rounded-tal-lg after:content-['']"
          [routerLink]="['/orders', order().id]"
        >
          <span class="block font-semibold">{{ order().restaurantName }}</span>
          <span class="block text-[0.8125rem] text-muted-ink">{{ day() }} · {{ outcome() }}</span>
          <span class="tal-visually-hidden">Order #{{ order().id }}</span>
        </a>
        <div class="flex flex-none flex-col items-end">
          <span class="font-bold">{{ order().total | talMoney }}</span>
          @if (canRepeat()) {
            <!-- Its own target, above the link that covers the row. -->
            <button
              type="button"
              class="relative -my-1.5 -me-2 min-h-(--tal-touch-target) rounded-tal-sm px-2 text-[0.875rem] font-semibold text-hibiscus hover:underline aria-disabled:cursor-progress aria-disabled:text-muted-ink aria-disabled:no-underline"
              [attr.aria-label]="'Order again from ' + order().restaurantName + ', order #' + order().id"
              [attr.aria-disabled]="again.running() !== null ? 'true' : null"
              (click)="repeat()"
            >
              Order again
            </button>
          }
        </div>
      </div>
      @if (problem(); as news) {
        <p class="m-0 mt-2 border-t border-line pt-2 text-[0.8125rem] break-words" role="alert">
          <b class="block font-semibold">{{ news.title }}</b>
          {{ news.detail }}
        </p>
      }
    </div>
  `,
})
export class EarlierOrderRowComponent {
  protected readonly again = inject(OrderAgainStore);

  readonly order = input.required<OrderSummaryDto>();

  protected readonly stage = computed(() => orderStage(this.order()));
  protected readonly day = computed(() => orderDay(this.order().placedAt));
  protected readonly outcome = computed(() => orderOutcomeCopy(this.order()));
  protected readonly canRepeat = computed(() => canOrderAgain(this.order()));
  protected readonly problem = computed(() => {
    const problem = this.again.problem();
    return problem?.orderId === this.order().id ? problem : null;
  });

  /** A row knows the kitchen, but not the dishes: the store reads those first. */
  protected repeat(): void {
    const { id, restaurantId, restaurantName } = this.order();
    void this.again.start({ id, restaurantId, restaurantName });
  }
}
