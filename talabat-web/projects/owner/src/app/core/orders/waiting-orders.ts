import { Injectable, computed, inject } from '@angular/core';

import { createTickingNow } from '../time/ticking-now';
import { ActiveOrdersStore } from './active-orders.store';
import { isUrgent } from './is-urgent';
import { waitingTime } from './waiting-time';

/**
 * The orders that wait for an answer, and the time of the oldest one (specs/009 D18 to D20). The order bar, the bell and the
 * tickets all count with this one clock, so they never disagree by a second.
 */
@Injectable({ providedIn: 'root' })
export class WaitingOrders {
  private readonly store = inject(ActiveOrdersStore);

  /** The time of the device, in milliseconds, new every second. */
  readonly now = createTickingNow();
  /** The server sends the oldest first. */
  readonly orders = computed(() => (this.store.orders() ?? []).filter((order) => order.fulfillmentStatus === 'AwaitingRestaurant'));
  readonly oldest = computed(() => this.orders()[0] ?? null);
  readonly time = computed(() => {
    const oldest = this.oldest();
    return oldest && waitingTime(oldest, this.now());
  });
  /** The last three minutes, and after the deadline. */
  readonly urgent = computed(() => isUrgent(this.time()));
}
