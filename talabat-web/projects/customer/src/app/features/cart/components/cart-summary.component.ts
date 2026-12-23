import { Component, inject } from '@angular/core';
import { MoneyPipe } from '@talabat/shared-util';
import { CartStore } from '../../../core/cart/cart.store';

@Component({
  selector: 'tal-cart-summary',
  imports: [MoneyPipe],
  template: `
    <section
      class="rounded-tal-md border border-line bg-white p-4 shadow-tal-sm"
      aria-label="Cart summary"
    >
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-base font-semibold text-ink">Order total</h2>
        <p class="text-[1.125rem] leading-6 font-bold text-ink" aria-live="polite">
          <span class="tal-visually-hidden">Grand total:</span>
          {{ store.total() | talMoney }}
        </p>
      </div>
    </section>
  `,
})
export class CartSummaryComponent {
  protected readonly store = inject(CartStore);
}
