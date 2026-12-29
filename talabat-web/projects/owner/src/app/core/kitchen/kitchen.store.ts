import { Injectable, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { OwnedRestaurantDetailsResponse, OwnedRestaurantResponse, RestaurantsApiService } from '@talabat/api-owner';
import { AuthStore } from '@talabat/core-auth';
import { createPollScheduler } from '@talabat/shared-util';
import { Observable, firstValueFrom, timeout } from 'rxjs';

import { OwnerAccessStore } from '../access/owner-access.store';
import { OWNER_POLL_INTERVALS } from '../config/owner-poll-intervals';
import { ANSWER_TIMEOUT_MS } from '../reading/answer-timeout';
import { createLatestRead } from '../reading/latest-read';
import { DeviceStorage } from '../storage/device-storage';

/** A pause, or its end, that the server didn't confirm. */
interface UnconfirmedPause {
  readonly kitchenId: number;
  readonly paused: boolean;
}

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

  private readonly knownDetails = signal<OwnedRestaurantDetailsResponse | null>(null);
  /** The chosen kitchen with its description and address. Null until its own endpoint has answered. */
  readonly details = computed(() => {
    const details = this.knownDetails();
    return details !== null && details.id === this.activeId() ? details : null;
  });
  private readonly readFailed = signal(false);
  /** There are no details to show, and the last read failed. */
  readonly detailsUnreadable = computed(() => this.details() === null && this.readFailed());

  /** Customers see a pause only on the market, and so does the owner. */
  readonly paused = computed(() => {
    const kitchen = this.chosen();
    return kitchen !== null && kitchen.isListed && kitchen.isPaused;
  });
  private readonly switchingIds = signal<ReadonlySet<number>>(new Set());
  /** The server hasn't confirmed a pause, or its end, yet. */
  readonly switching = computed(() => {
    const id = this.activeId();
    return id !== null && this.switchingIds().has(id);
  });
  private readonly unconfirmed = signal<UnconfirmedPause | null>(null);
  /** The last pause, or its end, failed, and the server still says the opposite. */
  readonly switchFailed = computed(() => {
    const wanted = this.unconfirmed();
    const kitchen = this.chosen();
    return wanted !== null && kitchen?.id === wanted.kitchenId && kitchen.isPaused !== wanted.paused;
  });

  private readonly scheduler = createPollScheduler({
    intervalMs: inject(OWNER_POLL_INTERVALS).restaurantPollMs,
    poll: () => void this.read(),
  });
  private readonly reads = createLatestRead();

  constructor() {
    // The list has just told the state of a new choice, so the first read is due in a minute.
    effect(() => {
      const id = this.activeId();
      untracked(() => {
        this.reads.stop();
        this.readFailed.set(false);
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

  /**
   * Stops new orders, or takes them again (D27). Nothing is assumed: the kitchen is paused when the server says so, and a
   * request that failed is never repeated. A second tap while it runs does nothing.
   */
  async setPaused(paused: boolean): Promise<void> {
    const kitchenId = this.activeId();
    if (kitchenId === null || this.switching()) return;
    this.switchingIds.update((ids) => new Set(ids).add(kitchenId));
    this.unconfirmed.set(null);
    try {
      await this.change((restaurantId) =>
        paused ? this.api.pauseRestaurant({ restaurantId }) : this.api.resumeRestaurant({ restaurantId }),
      );
    } catch {
      const kitchen = this.kitchens().find(({ id }) => id === kitchenId);
      // Only the answer was lost when the read after it shows the change.
      if (kitchen?.isPaused !== paused) this.unconfirmed.set({ kitchenId, paused });
    }
    this.switchingIds.update((ids) => new Set([...ids].filter((id) => id !== kitchenId)));
  }

  /** The person has seen the failure and left. */
  forgetFailedSwitch(): void {
    this.unconfirmed.set(null);
  }

  /**
   * Sends a change of the chosen kitchen and shows the kitchen the server answers with. Then it reads the kitchen again
   * (D14), also after a failure, because only the answer may have been lost. Rejects when the change failed.
   */
  async change(
    send: (restaurantId: number) => Observable<OwnedRestaurantDetailsResponse>,
  ): Promise<OwnedRestaurantDetailsResponse> {
    const restaurantId = this.activeId();
    if (restaurantId === null) throw new Error('No kitchen is chosen');
    try {
      const fresh = await firstValueFrom(send(restaurantId).pipe(timeout(ANSWER_TIMEOUT_MS)));
      this.show(fresh);
      void this.read();
      return fresh;
    } catch (error: unknown) {
      await this.read();
      throw error;
    }
  }

  /** Reads the chosen kitchen now. Resolves when this read, or a newer one that replaced it, has its outcome. */
  read(): Promise<void> {
    const restaurantId = this.activeId();
    if (restaurantId === null) return Promise.resolve();
    this.readFailed.set(false);
    return this.reads.start(this.api.getMyRestaurant({ restaurantId }), {
      next: (fresh) => {
        this.show(fresh);
        this.scheduler.settled({ ok: true });
      },
      error: () => {
        this.readFailed.set(true);
        this.scheduler.settled({ ok: false });
      },
    });
  }

  private show(fresh: OwnedRestaurantDetailsResponse): void {
    this.list.update((kitchens) => kitchens?.map((kitchen) => (kitchen.id === fresh.id ? fresh : kitchen)));
    if (fresh.id === this.activeId()) this.knownDetails.set(fresh);
    // What was asked for is there. A later change by somebody else is not a failure of this device.
    this.unconfirmed.update((wanted) =>
      wanted?.kitchenId === fresh.id && wanted.paused === fresh.isPaused ? null : wanted,
    );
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
