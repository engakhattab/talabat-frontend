import { DOCUMENT, DestroyRef, Signal, computed, effect, inject, signal } from '@angular/core';
import { CustomerOrderStatus, OrderDetailResponse } from '@talabat/api-customer';

/** How long the green "Delivered" screen stays before the order opens as a receipt (specs/008, D15). */
const FRESH_FOR_MS = 2 * 60 * 60 * 1000;

/**
 * Whether the food has just arrived: `true` for two hours after `deliveredAt`, and it turns `false` by itself while the
 * page stays open. A delivery without a time isn't fresh. This is the only place that knows the two hours.
 */
export function injectFreshDelivery(
  order: Signal<Pick<OrderDetailResponse, 'status' | 'timeline'> | null>,
): Signal<boolean> {
  const document = inject(DOCUMENT);
  const now = signal(Date.now());
  const look = (): void => now.set(Date.now());

  const freshUntil = computed(() => {
    const current = order();
    if (current?.status !== CustomerOrderStatus.Delivered || !current.timeline.deliveredAt) return null;
    return Date.parse(current.timeline.deliveredAt) + FRESH_FOR_MS;
  });

  effect((onCleanup) => {
    const until = freshUntil();
    // Looks again as long as there is time left: a timer may fire a moment too early.
    const left = (until ?? 0) - now();
    if (left <= 0) return;
    const timer = setTimeout(look, left);
    onCleanup(() => clearTimeout(timer));
  });

  // Timers stand still while a laptop sleeps.
  document.addEventListener('visibilitychange', look);
  inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', look));

  // The clock is read here too: `now` only says when to look again.
  return computed(() => Math.max(now(), Date.now()) < (freshUntil() ?? 0));
}
