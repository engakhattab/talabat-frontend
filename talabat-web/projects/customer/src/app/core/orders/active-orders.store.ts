import { Injectable, computed, inject, linkedSignal, signal } from '@angular/core';
import { OrderDetailResponse, OrderSummaryDto } from '@talabat/api-customer';

import { ProfileStore } from '../profile/profile.store';
import { orderStage } from './order-stage';

export type ActiveOrder = Pick<
  OrderSummaryDto,
  'id' | 'restaurantName' | 'status' | 'deliveryAgentAssigned' | 'placedAt'
>;

/**
 * The customer's orders that aren't over, newest first, as last heard. It never asks: the strip, the list and the
 * order's own page tell it what they read, so nobody asks twice. They belong to one customer and go with them.
 */
@Injectable({ providedIn: 'root' })
export class ActiveOrdersStore {
  private readonly profile = inject(ProfileStore);
  /** Whose orders these are, or `null` without a signed-in customer who has a profile. */
  readonly customerId = computed(() => (this.profile.hasProfile() ? (this.profile.profile()?.id ?? null) : null));

  private readonly ordersState = linkedSignal<number | null, readonly ActiveOrder[]>({
    source: this.customerId,
    computation: () => [],
  });
  readonly orders = this.ordersState.asReadonly();
  /** When the server last said something about them. */
  private readonly heardAtState = signal<Date | null>(null);
  readonly heardAt = this.heardAtState.asReadonly();

  /** The newest page of the list. `customerId` is who asked for it. */
  heardAll(customerId: number | null, newest: readonly ActiveOrder[]): void {
    if (customerId === null || customerId !== this.customerId()) return;
    this.heardAtState.set(new Date());
    this.ordersState.set(newest.filter((order) => !orderStage(order).isOver));
  }

  /** One order, from its own page. */
  heard(order: OrderDetailResponse): void {
    if (order.customerId !== this.customerId()) return;
    this.heardAtState.set(new Date());
    this.ordersState.update((orders) => {
      const others = orders.filter(({ id }) => id !== order.id);
      if (orderStage(order).isOver) return others;
      return [...others, order].sort((a, b) => Date.parse(b.placedAt) - Date.parse(a.placedAt));
    });
  }
}
