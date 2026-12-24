import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { CartStore } from '../core/cart/cart.store';

/** The way to the tray, on top of every page of a signed-in customer (D6): white, with the number of dishes on it. */
@Component({
  selector: 'tal-tray-button',
  imports: [RouterLink],
  host: { class: 'flex-none' },
  template: `
    <a
      class="relative grid size-11.5 place-items-center rounded-tal-md bg-canvas text-ink no-underline ring-[1.5px] ring-line hover:bg-soft"
      routerLink="/cart"
      [attr.aria-label]="name()"
    >
      <svg
        class="size-6.5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M3 17.5h18M5 17.5a7 7 0 0 1 14 0M12 10.5V8.5M10.5 7.5h3"></path>
      </svg>
      @if (cart.totalItemCount(); as count) {
        <span
          class="absolute -end-1.5 -top-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-saffron px-1.5 text-[0.8125rem] font-bold ring-2 ring-night"
          aria-hidden="true"
          >{{ count }}</span
        >
      }
    </a>
  `,
})
export class TrayButtonComponent {
  protected readonly cart = inject(CartStore);

  protected readonly name = computed(() => {
    const count = this.cart.totalItemCount();
    return `Your tray, ${count === 0 ? 'empty' : count === 1 ? '1 dish' : `${count} dishes`}`;
  });
}
