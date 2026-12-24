import { Component, booleanAttribute, computed, input } from '@angular/core';
import { PendingDeliveryResponse } from '@talabat/api-delivery';
import { OrderRingComponent } from '@talabat/shared-ui';
import { CountPipe } from '@talabat/shared-util';

import { CashPipe } from '../../ui/cash.pipe';
import { IconComponent } from '../../ui/icon.component';
import { kitchenStage } from '../../ui/kitchen-stage';

/**
 * One waiting delivery (board 66), presentational. It shows only what an agent needs to choose: the kitchen, where it
 * is, whether the food is ready, how long it has waited, the dishes and the cash. The *Queue* carries no customer data,
 * and the card names each field it shows instead of rendering the object.
 *
 * A delivery someone else took keeps its place and its height, so nothing below it moves (specs/008 D21).
 */
@Component({
  selector: 'tal-queue-card',
  imports: [CashPipe, CountPipe, IconComponent, OrderRingComponent],
  template: `
    <article class="tal-card p-4" [class.tal-ops-grey]="taken()">
      <div class="flex items-start gap-3">
        <tal-order-ring class="shrink-0" [filled]="stage().filled" [state]="stage().state" [size]="48" />
        <div class="min-w-0 flex-1">
          <p class="m-0 flex flex-wrap items-baseline justify-between gap-x-3">
            <span class="font-semibold">{{ stage().label }}</span>
            <span class="text-sm text-muted-ink">{{ waiting() }}</span>
          </p>
          <h3 class="tal-ops-title">{{ delivery().restaurantName }}</h3>
        </div>
      </div>
      <p class="mb-0 mt-2 flex items-center gap-2">
        <tal-icon name="pin" [size]="20" /><span class="min-w-0">{{ delivery().pickupStreet }}, {{ delivery().pickupCity }}</span>
      </p>
      <p class="mb-0 mt-1 flex items-center gap-2">
        <tal-icon name="cash" [size]="20" />
        <span>{{ delivery().dishCount | talCount: 'dish' : 'dishes' }}, collect <strong>{{ delivery().orderTotal | talCash }}</strong></span>
      </p>
      @if (taken()) {
        <p class="tal-ops-taken">Someone took it</p>
      } @else {
        <ng-content />
      }
    </article>
  `,
})
export class QueueCardComponent {
  readonly delivery = input.required<PendingDeliveryResponse>();
  /** The time the queue was last read, in epoch milliseconds: the waiting time is measured against it. */
  readonly now = input.required<number>();
  readonly taken = input(false, { transform: booleanAttribute });

  protected readonly stage = computed(() => kitchenStage(this.delivery().fulfillmentStatus));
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
