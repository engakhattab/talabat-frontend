import { Injectable, computed, inject, resource, signal } from '@angular/core';
import { OwnedRestaurantResponse, RestaurantsApiService } from '@talabat/api-owner';
import { firstValueFrom } from 'rxjs';

import { OwnerAccessStore } from '../access/owner-access.store';
import { DeviceStorage } from '../storage/device-storage';

/**
 * The owner's kitchens and the one this device is for (specs/009 D9). One kitchen opens by itself; with several, the
 * person chooses once and the device remembers the id. It reads the list when it is first injected, so only the shell,
 * which is behind the guards, and what is inside it may inject it.
 */
@Injectable({ providedIn: 'root' })
export class KitchenStore {
  private readonly api = inject(RestaurantsApiService);
  private readonly access = inject(OwnerAccessStore);
  private readonly storage = inject(DeviceStorage);

  private readonly chosenId = signal(this.storedId());
  private readonly list = resource({ loader: () => this.load() });

  readonly loading = this.list.isLoading;
  /** `resource` wraps a rejection that is not an `Error`, such as our plain `OwnerError`, in `.cause`. */
  readonly error = computed<unknown>(() => this.list.error()?.cause ?? this.list.error());
  readonly kitchens = computed<readonly OwnedRestaurantResponse[]>(() => (this.list.hasValue() ? this.list.value() : []));

  /** The kitchen of this device, or null while it is unknown or the person still has to choose. */
  readonly chosen = computed(() => {
    const kitchens = this.kitchens();
    if (kitchens.length === 1) return kitchens[0] ?? null;
    return kitchens.find((kitchen) => kitchen.id === this.chosenId()) ?? null;
  });

  choose(id: number): void {
    this.chosenId.set(id);
    this.storage.write('kitchen', String(id));
  }

  reload(): void {
    this.list.reload();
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
