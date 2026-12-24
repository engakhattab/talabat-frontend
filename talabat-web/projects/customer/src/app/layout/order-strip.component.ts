import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CustomerOrderStatus, OrdersApiService } from '@talabat/api-customer';
import { OrderRingComponent, StripComponent } from '@talabat/shared-ui';
import { formatStageTime } from '@talabat/shared-util';
import { firstValueFrom } from 'rxjs';

import { CartStore } from '../core/cart/cart.store';
import { CUSTOMER_POLL_INTERVALS } from '../core/config/customer-poll-intervals';
import { isUnclear } from '../core/errors/app-error';
import { ActiveOrdersStore } from '../core/orders/active-orders.store';
import { orderInShort } from '../core/orders/order-in-short';
import { orderStage } from '../core/orders/order-stage';
import { createPollScheduler } from '../core/polling/poll-scheduler';

/** As many as a page of the Orders list. An order that is still active is among the newest. */
const NEWEST = 10;

/**
 * The live order above the phone's tabs (board 63; specs/008, D14): the newest one, and how many more there are. It asks
 * only while it is on the screen, so it rests while the Orders list or an order's own page asks for itself.
 */
@Component({
  selector: 'tal-order-strip',
  imports: [OrderRingComponent, RouterLink, StripComponent],
  template: `
    <!-- Always here, so a screen reader hears a new stage. -->
    <div role="status">
      @if (newest(); as order) {
        <a
          [class.grayscale]="staleSince()"
          class="mx-3 mb-2 block rounded-tal-lg text-inherit no-underline"
          data-testid="order-strip"
          [routerLink]="more() > 0 ? '/orders' : '/orders/' + order.id"
        >
          <tal-strip [heading]="words().heading" [detail]="words().detail">
            <tal-order-ring strip-start [filled]="stage().segments" [state]="stage().ring" [size]="44" />
            @if (more(); as count) {
              <span strip-end class="flex-none rounded-tal-xs bg-night-card px-2.5 py-1 text-[0.8125rem] font-semibold">
                &ngsp;+{{ count }} more
              </span>
            }
            <svg
              strip-end
              class="tal-icon-directional size-5.5 flex-none"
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
          </tal-strip>
        </a>
      }
    </div>
  `,
})
export class OrderStripComponent {
  private readonly api = inject(OrdersApiService);
  private readonly cart = inject(CartStore);
  private readonly active = inject(ActiveOrdersStore);

  protected readonly newest = computed(() => this.active.orders()[0] ?? null);
  protected readonly more = computed(() => Math.max(0, this.active.orders().length - 1));
  protected readonly stage = computed(() => orderStage(this.newest() ?? { status: CustomerOrderStatus.Placed }));
  protected readonly words = computed(() => {
    const order = this.newest();
    if (!order) return { heading: '', detail: null };
    const time = this.staleSince();
    if (time) return { heading: orderInShort(order).heading, detail: `Not up to date since ${time}` };
    // With a number beside it there is no room for more, and the tap opens the list, which has it.
    const { heading, detail } = orderInShort(order);
    return { heading, detail: `Order #${order.id}${detail && this.more() === 0 ? ` · ${detail}` : ''}` };
  });

  private readonly askingFailed = signal(false);
  protected readonly staleSince = computed(() => (this.askingFailed() ? formatStageTime(this.active.heardAt()?.toISOString()) : null));

  private generation = 0;
  private readonly poller = createPollScheduler({
    intervalMs: inject(CUSTOMER_POLL_INTERVALS).orderListPollMs,
    poll: () => void this.ask(),
  });

  constructor() {
    effect((onCleanup) => {
      // Asks when it appears, and again when a tray was sent beside it.
      if (this.active.customerId() === null || this.cart.locked()) return;
      untracked(() => void this.ask());
      onCleanup(() => {
        this.generation += 1;
        this.poller.halt();
      });
    });
  }

  private async ask(): Promise<void> {
    const generation = ++this.generation;
    const customer = this.active.customerId();
    try {
      const { items } = await firstValueFrom(this.api.getOrders({ page: 1, pageSize: NEWEST }));
      if (generation !== this.generation) return;
      this.active.heardAll(customer, items);
      this.askingFailed.set(false);
      this.poller.settled({ ok: true, keepPolling: this.newest() !== null });
    } catch (error) {
      if (generation !== this.generation) return;
      // The last state stays, greyed and with its time (specs/008, D34).
      this.askingFailed.set(true);
      this.poller.settled({ ok: false, keepPolling: this.newest() !== null || isUnclear(error) });
    }
  }
}
