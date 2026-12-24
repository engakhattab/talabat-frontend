import { DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { CartStore } from '../cart/cart.store';
import { DeliveryAddressStore } from '../delivery-address/delivery-address.store';
import { ProfileStore } from '../profile/profile.store';
import { UnansweredOrderStore } from './unanswered-order.store';

/** So long the server may still be working on an order nobody waits for any more. */
const STILL_WORKING_MS = 30_000;

/**
 * Crosses the note out once the customer has opened their orders and the tray was read again after that: if the order
 * had arrived, the tray is empty now, and the address chosen for it is done with. A full tray says nothing while the
 * server may still be at work, so it is read once more when that time is up. The shell calls this once, so it watches
 * every page. Call it in an injection context.
 */
export function settleUnansweredOrder(): void {
  const router = inject(Router);
  const order = inject(UnansweredOrderStore);
  const cart = inject(CartStore);
  const address = inject(DeliveryAddressStore);
  const profile = inject(ProfileStore);
  const landed = toSignal(router.events.pipe(filter((event) => event instanceof NavigationEnd)));
  const looking = computed(() => /^\/orders(?:[/?#]|$)/.test(landed()?.urlAfterRedirects ?? ''));

  let lastLook: ReturnType<typeof setTimeout> | undefined;
  inject(DestroyRef).onDestroy(() => clearTimeout(lastLook));

  const settle = async (customerId: number, sentAt: number, isLastLook = false): Promise<void> => {
    const isCurrent = await cart.reload(true);
    // Another customer, another order, or an answer in the meantime: this look is about nothing any more.
    if (!isCurrent || profile.profile()?.id !== customerId || order.sentAt() !== sentAt) return;

    const remaining = sentAt + STILL_WORKING_MS - Date.now();
    if (!cart.isEmpty() && !isLastLook && remaining > 0) {
      clearTimeout(lastLook);
      lastLook = setTimeout(() => void settle(customerId, sentAt, true), Math.min(remaining, STILL_WORKING_MS));
      return;
    }
    if (cart.isEmpty()) address.forgetChoice();
    order.crossOut(customerId);
  };

  effect(() => {
    const customer = profile.profile()?.id;
    const sentAt = order.sentAt();
    // While it is still being sent there is nothing to look for yet.
    if (!looking() || sentAt === null || cart.locked() || customer === undefined) return;
    untracked(() => void settle(customer, sentAt));
  });
}
