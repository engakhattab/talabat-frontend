import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/** The way back to the orders and the number of this one. A wide screen has the header for the way back (board 65). */
@Component({
  selector: 'tal-order-top-row',
  imports: [RouterLink],
  host: { class: 'relative block pt-[env(safe-area-inset-top)]' },
  template: `
    <div class="flex min-h-14 items-center px-3">
      <a
        class="grid size-11 flex-none place-items-center rounded-tal-sm text-inherit no-underline"
        routerLink="/orders"
        aria-label="Back to your orders"
      >
        <svg
          class="tal-icon-directional size-6.5"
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
      <p class="m-0 min-w-0 flex-1 text-center font-bold">
        @if (orderId() !== null) {
          Order #{{ orderId() }}
        }
      </p>
      <span class="size-11 flex-none" aria-hidden="true"></span>
    </div>
  `,
})
export class OrderTopRowComponent {
  /** `null` for a link that names no order. */
  readonly orderId = input.required<number | null>();
}
