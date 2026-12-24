import { Component, input, output } from '@angular/core';
import { AddressResponse } from '@talabat/api-customer';

import { doorOf, placeOf } from '../../../core/delivery-address/address-copy';

/** One saved address with what can be done to it (board 63). It has no name such as Home or Work. */
@Component({
  selector: 'tal-address-card',
  template: `
    <div
      class="flex items-start gap-3.5 rounded-tal-lg bg-canvas px-4 pt-4 pb-1.5 ring-inset"
      [class]="address().isDefault ? 'ring-[2.5px] ring-ink' : 'ring-[1.5px] ring-line'"
    >
      <svg
        class="mt-0.5 size-6 flex-none"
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
      <div class="min-w-0 flex-1">
        <div class="flex items-start gap-3">
          <p class="m-0 min-w-0 flex-1 break-words">
            <b class="block font-semibold"><bdi>{{ doorOf(address()) }}</bdi>&ngsp;</b>
            <span class="text-[0.8125rem] text-muted-ink"><bdi>{{ placeOf(address()) }}</bdi>&ngsp;</span>
          </p>
          @if (address().isDefault) {
            <span class="flex-none rounded-tal-xs bg-soft px-2.5 py-1 text-[0.8125rem] font-semibold text-muted-ink">Default&ngsp;</span>
          }
        </div>
        <div class="mt-0.5 flex flex-wrap items-center gap-x-6">
          @if (!address().isDefault) {
            <button type="button" [class]="action + ' text-hibiscus'" [disabled]="busy()" (click)="makeDefault.emit()">
              <span>Make it the default<span class="tal-visually-hidden">&ngsp;{{ doorOf(address()) }}</span></span>
            </button>
          }
          <button type="button" [class]="action + ' text-muted-ink'" [disabled]="busy()" (click)="remove.emit()">
            <svg
              class="size-5 flex-none"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"></path>
            </svg>
            <span>Remove<span class="tal-visually-hidden">&ngsp;{{ doorOf(address()) }}</span></span>
          </button>
        </div>
      </div>
    </div>
  `,
})
export class AddressCardComponent {
  readonly address = input.required<AddressResponse>();
  /** Something is happening to one of the addresses, so the others wait. */
  readonly busy = input(false);

  readonly makeDefault = output<void>();
  readonly remove = output<void>();

  protected readonly doorOf = doorOf;
  protected readonly placeOf = placeOf;
  protected readonly action =
    'inline-flex min-h-11 items-center gap-2 rounded-tal-sm font-semibold hover:underline disabled:text-muted-ink disabled:no-underline';
}
