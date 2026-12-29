import { Injectable, computed, inject, signal } from '@angular/core';
import { OpeningHoursResponse, OwnedRestaurantDetailsResponse, RestaurantsApiService } from '@talabat/api-owner';
import { Observable } from 'rxjs';

import { isOwnerError } from '../../core/errors/is-owner-error';
import { OwnerErrorCode } from '../../core/errors/owner-error-code';
import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { SaveOutcome } from './save-outcome';

/** What the person was told nothing about, because they had left the page. */
const MISSED_WORDS = {
  hours: 'Your new hours weren’t saved. Try again.',
  description: 'The text about your kitchen wasn’t saved. Try again.',
} as const;

type Part = keyof typeof MISSED_WORDS;

interface Missed {
  readonly kitchenId: number;
  readonly part: Part;
}

/**
 * Saves the hours and the description of the chosen kitchen (specs/009 D28). The kitchen itself lives in `KitchenStore`.
 * This store outlives the page, so a failure that comes later is still there when the person comes back.
 */
@Injectable({ providedIn: 'root' })
export class KitchenSettingsStore {
  private readonly api = inject(RestaurantsApiService);
  private readonly kitchens = inject(KitchenStore);

  private readonly lateFailures = signal<readonly Missed[]>([]);
  /** What was not saved in this kitchen after the person had left the page. */
  readonly missed = computed(() =>
    this.lateFailures()
      .filter(({ kitchenId }) => kitchenId === this.kitchens.activeId())
      .map(({ part }) => MISSED_WORDS[part]),
  );

  saveHours(hours: OpeningHoursResponse): Promise<SaveOutcome> {
    return this.save(
      'hours',
      (restaurantId) => this.api.updateOpeningHours({ restaurantId, updateOpeningHoursRequest: hours }),
      ({ openingHours }) => openingHours.opensAt === hours.opensAt && openingHours.closesAt === hours.closesAt,
    );
  }

  saveDescription(description: string): Promise<SaveOutcome> {
    return this.save(
      'description',
      (restaurantId) => this.api.updateDescription({ restaurantId, updateDescriptionRequest: { description } }),
      (kitchen) => kitchen.description === description,
    );
  }

  miss(kitchenId: number, part: Part): void {
    this.lateFailures.update((failures) => [...failures.filter((entry) => !isSame(entry, kitchenId, part)), { kitchenId, part }]);
  }

  /** The person has seen what this kitchen missed. Another kitchen keeps its own. */
  forgetMissed(kitchenId: number | null): void {
    this.lateFailures.update((failures) => failures.filter((entry) => entry.kitchenId !== kitchenId));
  }

  /** `isDone` recognises the change in the kitchen that was read after a failure: then only the answer was lost. */
  private async save(
    part: Part,
    send: (restaurantId: number) => Observable<OwnedRestaurantDetailsResponse>,
    isDone: (kitchen: OwnedRestaurantDetailsResponse) => boolean,
  ): Promise<SaveOutcome> {
    const kitchenId = this.kitchens.activeId();
    this.lateFailures.update((failures) => failures.filter((entry) => !isSame(entry, kitchenId, part)));
    try {
      return { kind: 'saved', kitchen: await this.kitchens.change(send) };
    } catch (error: unknown) {
      if (isOwnerError(error) && error.code === OwnerErrorCode.InvalidOpeningHours) return { kind: 'equal-times' };
      const kitchen = this.kitchens.details();
      return kitchen?.id === kitchenId && isDone(kitchen) ? { kind: 'saved', kitchen } : { kind: 'failed' };
    }
  }
}

function isSame(entry: Missed, kitchenId: number | null, part: Part): boolean {
  return entry.kitchenId === kitchenId && entry.part === part;
}
