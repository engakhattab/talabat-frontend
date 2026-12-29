import { Injectable, computed, inject, signal } from '@angular/core';
import { OpeningHoursResponse, RestaurantsApiService } from '@talabat/api-owner';

import { isOwnerError } from '../../core/errors/is-owner-error';
import { OwnerErrorCode } from '../../core/errors/owner-error-code';
import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { SaveOutcome } from './save-outcome';

/**
 * Saves the hours and the description of the chosen kitchen (specs/009 D28). The kitchen itself lives in `KitchenStore`.
 * This store outlives the page, so a failure that comes later is still there when the person comes back.
 */
@Injectable({ providedIn: 'root' })
export class KitchenSettingsStore {
  private readonly api = inject(RestaurantsApiService);
  private readonly kitchens = inject(KitchenStore);

  private readonly lateFailure = signal<{ readonly kitchenId: number; readonly words: string } | null>(null);
  /** What was not saved after the person had left the page. */
  readonly missed = computed(() => {
    const failure = this.lateFailure();
    return failure !== null && failure.kitchenId === this.kitchens.activeId() ? failure.words : null;
  });

  saveHours(hours: OpeningHoursResponse): Promise<SaveOutcome> {
    return this.save((restaurantId) => this.api.updateOpeningHours({ restaurantId, updateOpeningHoursRequest: hours }));
  }

  saveDescription(description: string): Promise<SaveOutcome> {
    return this.save((restaurantId) =>
      this.api.updateDescription({ restaurantId, updateDescriptionRequest: { description } }),
    );
  }

  miss(kitchenId: number, words: string): void {
    this.lateFailure.set({ kitchenId, words });
  }

  forgetMissed(): void {
    this.lateFailure.set(null);
  }

  private async save(send: Parameters<KitchenStore['change']>[0]): Promise<SaveOutcome> {
    try {
      return { kind: 'saved', kitchen: await this.kitchens.change(send) };
    } catch (error: unknown) {
      const refused = isOwnerError(error) && error.code === OwnerErrorCode.InvalidOpeningHours;
      return { kind: refused ? 'equal-times' : 'failed' };
    }
  }
}
