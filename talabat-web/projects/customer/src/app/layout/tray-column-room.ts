import { Signal, computed, effect, inject, signal } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';

import { CartStore } from '../core/cart/cart.store';
import { UnansweredOrderStore } from '../core/placed-order/unanswered-order.store';
import { injectTrayColumnRoom } from '../core/viewport/wide-layout';
import { PageScene } from './page-scene';

const STORAGE_KEY = 'talabat.trayColumn';

/**
 * Whether the tray stands beside the page (specs/008, D11): from 1280px, on a kitchen page always, in the market while
 * it holds something, and nowhere else.
 *
 * After a reload of the market nobody knows for a second whether there is a tray. This tab remembers what it was, one
 * yes or nothing, so the column has its room from the start and the page doesn't jump.
 */
export function injectTrayColumn(scene: Signal<PageScene | null>): Signal<boolean> {
  const hasRoom = injectTrayColumnRoom();
  const auth = inject(AuthStore);
  const cart = inject(CartStore);
  const unanswered = inject(UnansweredOrderStore);
  const hadDishes = signal(readHint());

  const holdsSomething = computed(() => {
    if (auth.initialized() && !auth.isAuthenticated()) return false;
    if (unanswered.exists()) return true;
    return cart.status() === 'loaded' ? !cart.isEmpty() : hadDishes();
  });

  effect(() => {
    if (scene() !== 'market') return;
    const isKnown = auth.initialized() && (!auth.isAuthenticated() || cart.status() === 'loaded');
    if (!isKnown) return;
    const holds = holdsSomething();
    hadDishes.set(holds);
    writeHint(holds);
  });

  return computed(() => hasRoom() && (scene() === 'kitchen' || (scene() === 'market' && holdsSomething())));
}

function readHint(): boolean {
  try {
    return sessionStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function writeHint(holds: boolean): void {
  try {
    if (holds) sessionStorage.setItem(STORAGE_KEY, '1');
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Without it the column only appears a moment later.
  }
}
