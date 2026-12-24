import { Component, input } from '@angular/core';

import { OrderDetailResponse } from '@talabat/api-customer';
import { MoneyPipe } from '@talabat/shared-util';

import { OrderLinesComponent } from './order-lines.component';

/** What was ordered and what it costs, all of it as the API sent it. */
@Component({
  selector: 'tal-order-dishes',
  imports: [MoneyPipe, OrderLinesComponent],
  host: { class: 'block' },
  template: `
    <tal-order-lines [items]="order().items" />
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
