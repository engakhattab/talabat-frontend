import { DestroyRef, Signal, inject, signal } from '@angular/core';

/**
 * The time of the device in milliseconds, new every second, for a countdown. Must be created in an injection context,
 * and stops with its owner. It reads the clock each time, so a tab that slept shows the right time again.
 */
export function createTickingNow(): Signal<number> {
  const now = signal(Date.now());
  const timer = setInterval(() => now.set(Date.now()), 1000);
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return now.asReadonly();
}
