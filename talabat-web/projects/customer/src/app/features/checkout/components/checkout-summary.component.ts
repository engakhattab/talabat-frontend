import { Component, computed, inject } from '@angular/core';

import { CountPipe, MoneyPipe } from '@talabat/shared-util';

import { CartStore } from '../../../core/cart/cart.store';

@Component({
  selector: 'tal-checkout-summary',
  imports: [CountPipe, MoneyPipe],
  template: `
    <section
      class="rounded-tal-md border border-line bg-white p-4 shadow-tal-sm"
      aria-label="Order summary"
    >
      <div class="flex items-center justify-between gap-3">
        <div class="min-w-0">
          <h2 class="text-base font-semibold text-ink">Order summary</h2>
          <p class="text-xs text-muted-ink">{{ store.totalItemCount() | talCount: 'item' }}</p>
        </div>
        <span
          class="rounded-tal-md bg-hibiscus-tint px-2 py-1 text-xs font-medium text-action"
        >
          Cash on Delivery
        </span>
      </div>

      <ul class="mt-4 list-none space-y-3 p-0" role="list">
        @for (item of items(); track item.productId) {
          <li class="flex items-baseline justify-between gap-3">
            <div class="min-w-0">
              <p class="break-words text-sm font-medium text-ink">{{ item.productName }}</p>
              <p class="text-xs text-muted-ink">
                {{ item.quantity }} × {{ item.unitPrice | talMoney }}
              </p>
            </div>
            <p class="shrink-0 text-sm font-semibold text-ink">
              {{ item.lineTotal | talMoney }}
            </p>
          </li>
        }
      </ul>

      <dl class="mt-4 border-t border-line pt-3">
        <div class="flex items-center justify-between gap-3">
          <dt class="text-sm font-semibold text-ink">Grand total</dt>
          <dd class="text-[1.125rem] leading-6 font-bold text-ink" aria-live="polite">
            <span class="tal-visually-hidden">Grand total:</span>
            {{ store.total() | talMoney }}
          </dd>
        </div>
      </dl>
    </section>
  `,
})
export class CheckoutSummaryComponent {
  protected readonly store = inject(CartStore);

  protected readonly items = computed(() => this.store.items());
}
