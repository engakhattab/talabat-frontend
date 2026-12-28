import { Injectable, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { OwnedRestaurantResponse, RestaurantsApiService } from '@talabat/api-owner';
import { AuthStore } from '@talabat/core-auth';
import { createPollScheduler } from '@talabat/shared-util';
import { Subscription, firstValueFrom, timeout } from 'rxjs';

import { OwnerAccessStore } from '../access/owner-access.store';
import { OWNER_POLL_INTERVALS } from '../config/owner-poll-intervals';
import { READ_TIMEOUT_MS } from '../config/read-timeout';
import { DeviceStorage } from '../storage/device-storage';

/**
 * The owner's kitchens and the one this device is for (specs/009 D9). One kitchen opens by itself; with several, the
 * person chooses once and the device remembers the id. It reads the list when it is first injected, so only the shell,
 * which is behind the guards, and what is inside it may inject it.
 *
 * From then on it reads the state of the chosen kitchen (open, paused, hours) every `restaurantPollMs` while the tab is
 * visible, and after every change (D14). A read that fails changes nothing: the orders say when the connection is lost.
 */
@Injectable({ providedIn: 'root' })
export class KitchenStore {
  private readonly api = inject(RestaurantsApiService);
  private readonly access = inject(OwnerAccessStore);
  private readonly storage = inject(DeviceStorage);
  private readonly auth = inject(AuthStore);

  private readonly chosenId = signal(this.storedId());
  private readonly list = resource({ loader: () => this.load() });

  readonly loading = this.list.isLoading;
  readonly failed = computed(() => this.list.error() !== undefined);
  readonly kitchens = computed<readonly OwnedRestaurantResponse[]>(() => (this.list.hasValue() ? this.list.value() : []));

  /** The kitchen of this device, or null while it is unknown or the person still has to choose. */
  readonly chosen = computed(() => {
    const kitchens = this.kitchens();
    if (kitchens.length === 1) return kitchens[0] ?? null;
    return kitchens.find((kitchen) => kitchen.id === this.chosenId()) ?? null;
  });

  /** The id of the chosen kitchen while the server may be asked about it: a session is there, and nothing was refused. */
  readonly activeId = computed(() =>
    this.auth.isAuthenticated() && !this.access.refused() ? (this.chosen()?.id ?? null) : null,
  );

  private readonly scheduler = createPollScheduler({
    intervalMs: inject(OWNER_POLL_INTERVALS).restaurantPollMs,
    poll: () => void this.refresh(),
  });
  private refreshing: Subscription | null = null;

  constructor() {
    // The list has just told the state of a new choice, so the first read is due in a minute.
    effect(() => {
      const id = this.activeId();
      untracked(() => {
        this.refreshing?.unsubscribe();
        if (id === null) this.scheduler.halt();
        else this.scheduler.settled({ ok: true });
      });
    });
  }

  choose(id: number): void {
    this.chosenId.set(id);
    this.storage.write('kitchen', String(id));
  }

  reload(): void {
    this.list.reload();
  }

  /** Takes orders again after a pause. Rejects when the server didn't confirm it. */
  async resume(): Promise<void> {
    const restaurantId = this.activeId();
    if (restaurantId === null) return;
    try {
      await firstValueFrom(this.api.resumeRestaurant({ restaurantId }));
    } finally {
      await this.refresh();
    }
  }

  /** Reads the state of the chosen kitchen again. Only the newest read counts, so an old answer can't undo a change. */
  private refresh(): Promise<void> {
    const restaurantId = this.activeId();
    if (restaurantId === null) return Promise.resolve();
    this.refreshing?.unsubscribe();
    return new Promise((resolve) => {
      const reading = this.api.getMyRestaurant({ restaurantId }).pipe(timeout(READ_TIMEOUT_MS));
      const refreshing = reading.subscribe({
        next: (fresh) => {
          this.list.update((kitchens) => kitchens?.map((kitchen) => (kitchen.id === fresh.id ? fresh : kitchen)));
          this.scheduler.settled({ ok: true });
        },
        error: () => this.scheduler.settled({ ok: false }),
      });
      refreshing.add(resolve);
      this.refreshing = refreshing;
    });
  }

  private async load(): Promise<OwnedRestaurantResponse[]> {
    const kitchens = await firstValueFrom(this.api.getMyRestaurants());
    if (kitchens.length === 0) this.access.refuse();
    if (!kitchens.some((kitchen) => kitchen.id === this.chosenId())) this.forgetChoice();
    return kitchens;
  }

  private forgetChoice(): void {
    this.chosenId.set(null);
    this.storage.write('kitchen', null);
  }

  private storedId(): number | null {
    const id = Number(this.storage.read('kitchen'));
    return Number.isInteger(id) && id > 0 ? id : null;
  }
}
