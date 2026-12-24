import { Component, input } from '@angular/core';

import { OrderDetailResponse } from '@talabat/api-customer';
import { MoneyPipe } from '@talabat/shared-util';

/** What was ordered and what it costs, all of it as the API sent it. */
@Component({
  selector: 'tal-order-dishes',
  imports: [MoneyPipe],
  host: { class: 'block' },
  template: `
    <ul class="m-0 grid list-none gap-2 p-0" role="list">
      @for (item of order().items; track item.productId) {
        <li class="flex items-baseline justify-between gap-4">
          <span class="min-w-0 break-words">{{ item.quantity }} ×&ngsp;<span>{{ item.productName }}</span></span>
          <span class="flex-none font-semibold">&ngsp;{{ item.lineTotal | talMoney }}</span>
        </li>
      }
    </ul>
    <p class="mt-3 flex items-baseline justify-between gap-4">
      <span class="text-[1.0625rem] font-bold">{{ totalLabel() }}</span>
      <span class="flex-none text-[1.375rem] font-bold">&ngsp;{{ order().total | talMoney }}</span>
    </p>
  `,
})
export class OrderDishesComponent {
  readonly order = input.required<Pick<OrderDetailResponse, 'items' | 'total'>>();
  /** "You pay in cash", "You paid", or only "Total" where nobody knows about the money. */
  readonly totalLabel = input.required<string>();
}
