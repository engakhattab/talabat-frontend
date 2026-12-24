import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OrderSummaryDto } from '@talabat/api-customer';
import { OrderRingComponent } from '@talabat/shared-ui';
import { CountPipe, MoneyPipe } from '@talabat/shared-util';

import { orderInShort } from '../../../core/orders/order-in-short';
import { orderStage } from '../../../core/orders/order-stage';
import { FloorTilesComponent } from '../../../ui/floor-tiles.component';
import { orderLook } from './order-look';

/** An order that isn't over, in the colour of its stage. All of it leads to its page. */
@Component({
  selector: 'tal-active-order-card',
  imports: [CountPipe, FloorTilesComponent, MoneyPipe, OrderRingComponent, RouterLink],
  host: { class: 'block' },
  template: `
    <a
      class="relative flex items-center gap-4 overflow-hidden rounded-tal-lg px-4 py-4 no-underline"
      [class]="look().surface + (look().surface.includes('text-') ? '' : ' text-ink')"
      [routerLink]="['/orders', order().id]"
    >
      @if (look().tiles; as colour) {
        <tal-floor-tiles [class]="colour" />
      }
      <tal-order-ring class="relative" [filled]="stage().segments" [state]="stage().ring" [size]="68" onPlate />
      <span class="relative min-w-0 flex-1 break-words">
        <span class="tal-display block text-[1.375rem]">{{ words().heading }}</span>
        @if (words().detail; as detail) {
          <span class="block text-[0.9375rem] font-semibold">{{ detail }}</span>
        }
        <span class="block text-[0.8125rem]"
          ><span class="tal-visually-hidden">Order&ngsp;</span>#{{ order().id }} ·
          {{ order().itemCount | talCount: 'dish' : 'dishes' }} · {{ order().total | talMoney }}</span
        >
      </span>
      <svg
        class="tal-icon-directional relative size-6 flex-none"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="m9 5 7 7-7 7"></path>
      </svg>
    </a>
  `,
})
export class ActiveOrderCardComponent {
  readonly order = input.required<OrderSummaryDto>();

  protected readonly words = computed(() => orderInShort(this.order()));
  protected readonly stage = computed(() => orderStage(this.order()));
  protected readonly look = computed(() => orderLook(this.order().status));
}
