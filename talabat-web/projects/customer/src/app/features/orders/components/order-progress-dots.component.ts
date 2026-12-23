import { Component, computed, input } from '@angular/core';
import { CustomerOrderStatus } from '@talabat/api-customer';

import { ORDER_STATUS_COPY } from '../copy/order-status-copy';

const PATH_LENGTH = 6;

/** Six-dot progress on the normal path for an order card (spec D14); nothing off the normal path. */
@Component({
  selector: 'tal-order-progress-dots',
  template: `
    @if (position(); as current) {
      <span
        data-testid="progress-dots"
        role="img"
        class="inline-flex items-center gap-1"
        [attr.aria-label]="'Step ' + current + ' of ' + dots.length"
      >
        @for (dot of dots; track dot) {
          <span
            class="size-2 rounded-full border"
            [class.bg-mint]="dot <= current"
            [class.border-mint]="dot <= current"
            [class.border-edge]="dot > current"
            [attr.data-dot]="dot <= current ? 'done' : 'todo'"
          ></span>
        }
      </span>
    }
  `,
})
export class OrderProgressDotsComponent {
  readonly status = input.required<CustomerOrderStatus>();

  protected readonly dots = Array.from({ length: PATH_LENGTH }, (_, index) => index + 1);

  /** 1-based step on the normal path, or null when the order left it. */
  protected readonly position = computed(() => {
    const index = ORDER_STATUS_COPY[this.status()].pathIndex;
    return index === null ? null : index + 1;
  });
}
