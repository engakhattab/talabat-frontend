import { Injectable, computed, inject, signal } from '@angular/core';
import { CatalogApiService, MenuResponse } from '@talabat/api-customer';
import { firstValueFrom, timeout } from 'rxjs';

import { CartStore } from './cart.store';

/** Longer than this nobody waits for a photo, or for words the server repeats when the tray is sent. */
const MENU_TIMEOUT_MS = 8_000;

/**
 * Today's menu of the kitchen whose dishes are on the tray (specs/008, D10): the photos, what ran out, and whether the
 * kitchen is open. A menu that did not load is `null`, and then nobody guesses: the server has the last word.
 */
@Injectable({ providedIn: 'root' })
export class TrayMenuStore {
  private readonly api = inject(CatalogApiService);
  private readonly cart = inject(CartStore);

  private readonly answer = signal<{ readonly restaurantId: number; readonly menu: MenuResponse | null } | null>(null);
  private readonly readsState = signal(0);
  private latest: { readonly restaurantId: number; readonly done: Promise<void> } | null = null;

  /** The menu, unless it belongs to a kitchen the tray was started from before. */
  readonly menu = computed(() => {
    const answer = this.answer();
    return answer !== null && answer.restaurantId === this.cart.restaurantId() ? answer.menu : null;
  });
  readonly isReading = computed(() => this.readsState() > 0);

  /** Reads the menu of a kitchen, now. Two who ask at the same moment share one request. It never fails. */
  read(restaurantId: number): Promise<void> {
    if (this.latest?.restaurantId === restaurantId && this.isReading()) return this.latest.done;

    const reading = { restaurantId, done: this.load(restaurantId) };
    this.latest = reading;
    return reading.done;
  }

  /** Reads the menu of a kitchen, unless somebody asked for it already. */
  ensure(restaurantId: number): Promise<void> {
    return this.latest?.restaurantId === restaurantId ? this.latest.done : this.read(restaurantId);
  }

  /** The next one who asks gets today’s answer, not the one from before. */
  forget(): void {
    this.latest = null;
  }

  private async load(restaurantId: number): Promise<void> {
    this.readsState.update((reads) => reads + 1);
    let menu: MenuResponse | null = null;
    try {
      menu = await firstValueFrom(this.api.getRestaurantMenu({ restaurantId }).pipe(timeout(MENU_TIMEOUT_MS)));
    } catch {
      // The tray works without it.
    } finally {
      this.readsState.update((reads) => reads - 1);
    }
    if (this.latest === null || this.latest.restaurantId === restaurantId) this.answer.set({ restaurantId, menu });
  }
}
