import { Component, computed, input } from '@angular/core';
import { PendingDeliveryResponse } from '@talabat/api-delivery';
import { StatusChipComponent, StatusChipTone } from '@talabat/shared-ui';

import { KITCHEN_STATUS_COPY } from '../../ui/kitchen-status-copy';

/**
 * One waiting delivery (design D7, user stories 19–21), presentational. It shows only what an agent needs to choose:
 * the restaurant, the pickup street and city, the kitchen status in words and how long the delivery has waited.
 * The queue carries no customer data, and the card names each field it shows instead of rendering the object.
 */
@Component({
  selector: 'tal-queue-card',
  imports: [StatusChipComponent],
  template: `
    <article class="tal-card p-4">
      <h3 class="font-display text-xl font-medium">{{ delivery().restaurantName }}</h3>
      <p class="mt-1">{{ delivery().pickupStreet }}, {{ delivery().pickupCity }}</p>
      <div class="mt-2 flex flex-wrap items-center gap-2">
        <tal-status-chip [label]="kitchenStatus()" [tone]="kitchenTone()" />
        <span class="text-muted-ink">{{ waiting() }}</span>
      </div>
      <ng-content />
    </article>
  `,
})
export class QueueCardComponent {
  readonly delivery = input.required<PendingDeliveryResponse>();
  /** The time the queue was last read, in epoch milliseconds: the waiting time is measured against it. */
  readonly now = input.required<number>();

  protected readonly kitchenStatus = computed(
    () => KITCHEN_STATUS_COPY[this.delivery().fulfillmentStatus] ?? 'Kitchen status unknown',
  );

  protected readonly kitchenTone = computed<StatusChipTone>(() =>
    this.delivery().fulfillmentStatus === 'ReadyForPickup' ? 'success' : 'warning',
  );

  protected readonly waiting = computed(() => waitingCopy(this.now() - Date.parse(this.delivery().createdAt)));
}

/** "Waiting 12 min", "Waiting 1 h 15 min"; an unreadable or future `createdAt` reads "Waiting under 1 min". */
function waitingCopy(elapsedMs: number): string {
  const minutes = Number.isFinite(elapsedMs) ? Math.floor(elapsedMs / 60_000) : 0;
  if (minutes < 1) return 'Waiting under 1 min';
  if (minutes < 60) return `Waiting ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `Waiting ${hours} h ${minutes % 60} min`;
}
