import { Component, input } from '@angular/core';
import { OrderLineItemDto } from '@talabat/api-customer';
import { MoneyPipe } from '@talabat/shared-util';

/** The dishes of an order, one line each. A dish may have several lines. */
@Component({
  selector: 'tal-order-lines',
  imports: [MoneyPipe],
  host: { class: 'block' },
  template: `
    <ul class="m-0 grid list-none gap-2 p-0" role="list">
      @for (item of items(); track $index) {
        <li class="flex items-baseline justify-between gap-4">
          <span class="min-w-0 break-words">{{ item.quantity }} ×&ngsp;<span>{{ item.productName }}</span></span>
          <span class="flex-none font-semibold">&ngsp;{{ item.lineTotal | talMoney }}</span>
        </li>
      }
    </ul>
  `,
})
export class OrderLinesComponent {
  readonly items = input.required<readonly OrderLineItemDto[]>();
}
