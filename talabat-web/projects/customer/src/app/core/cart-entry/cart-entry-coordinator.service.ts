import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom, take } from 'rxjs';
import { DialogService } from '@talabat/shared-ui';
import { AuthStore } from '@talabat/core-auth';
import { CartEntryRequest } from './cart-entry-request';
import { CartStore } from '../cart/cart.store';
import { AppError } from '../errors/app-error';
import { CrossRestaurantDialogComponent } from './cross-restaurant-dialog.component';
import { RememberedDishStore } from './remembered-dish.store';

export type CartEntryOutcome =
  | 'authentication-started'
  | 'added'
  | 'conflict-kept-current'
  | 'conflict-resolved'
  | 'error';

/**
 * Puts a dish on the tray, whatever stands in between: a guest's dish is remembered until after sign-in, and a dish of
 * another kitchen asks its question first.
 */
@Injectable({ providedIn: 'root' })
export class CartEntryCoordinator {
  private readonly cartStore = inject(CartStore);
  private readonly auth = inject(AuthStore);
  private readonly dialog = inject(DialogService);
  private readonly rememberedDish = inject(RememberedDishStore);

  private readonly lastOutcome = signal<CartEntryOutcome | null>(null);

  private readonly lastError = signal<AppError | null>(null);

  readonly outcome = this.lastOutcome.asReadonly();
  /** Why the last dish was refused, when the outcome is `error`. */
  readonly error = this.lastError.asReadonly();

  async handle(request: CartEntryRequest): Promise<CartEntryOutcome> {
    this.reset();
    const dish = { ...request, quantity: request.quantity ?? 1 };

    if (!this.auth.isAuthenticated()) {
      this.rememberedDish.remember(dish);
      this.lastOutcome.set('authentication-started');
      return 'authentication-started';
    }

    const result = await this.cartStore.addItem(dish);

    if (result.kind === 'added') {
      this.lastOutcome.set('added');
      return 'added';
    }

    if (result.kind === 'conflict') {
      const choice = await this.openConflictDialog();
      const answer = await this.cartStore.resolveConflict(choice);
      if (answer?.kind === 'error') return this.refused(answer.error);
      const outcome =
        choice === 'clear-and-add' ? 'conflict-resolved' : 'conflict-kept-current';
      this.lastOutcome.set(outcome);
      return outcome;
    }

    return this.refused(result.error);
  }

  reset(): void {
    this.lastOutcome.set(null);
    this.lastError.set(null);
  }

  private refused(error: AppError): CartEntryOutcome {
    this.lastError.set(error);
    this.lastOutcome.set('error');
    return 'error';
  }

  private async openConflictDialog(): Promise<'clear-and-add' | 'keep-current'> {
    const ref = this.dialog.openModal<'clear-and-add' | 'keep-current', void, CrossRestaurantDialogComponent>(
      CrossRestaurantDialogComponent,
      { ariaLabel: 'Cross-restaurant cart conflict' },
    );
    const choice = await firstValueFrom(ref.closed.pipe(take(1)));
    return choice ?? 'keep-current';
  }
}
