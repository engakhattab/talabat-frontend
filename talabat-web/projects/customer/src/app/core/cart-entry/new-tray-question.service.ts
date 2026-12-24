import { Injectable, inject } from '@angular/core';
import { DialogService } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { ConflictResolution } from '../cart/cart.store';
import { injectWideLayout } from '../viewport/wide-layout';
import { DishWords } from './cart-entry-request';
import { CrossRestaurantDialogComponent } from './cross-restaurant-dialog.component';

/** Asks whether a tray of another kitchen may go. Closing the question in any other way keeps the tray. */
@Injectable({ providedIn: 'root' })
export class NewTrayQuestion {
  private readonly dialog = inject(DialogService);
  private readonly isWide = injectWideLayout();

  async ask(words: DishWords | undefined): Promise<ConflictResolution> {
    const config = { ariaLabel: 'Start a new tray?', data: words, maxWidth: '27rem' };
    const ref = this.isWide()
      ? this.dialog.openModal<ConflictResolution, DishWords, CrossRestaurantDialogComponent>(CrossRestaurantDialogComponent, config)
      : this.dialog.openSheet<ConflictResolution, DishWords, CrossRestaurantDialogComponent>(CrossRestaurantDialogComponent, config);
    return (await firstValueFrom(ref.closed, { defaultValue: undefined })) ?? 'keep-current';
  }
}
