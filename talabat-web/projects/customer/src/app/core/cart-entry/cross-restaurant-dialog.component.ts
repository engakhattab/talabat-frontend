import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { ButtonComponent } from '@talabat/shared-ui';

import { CartStore } from '../cart/cart.store';
import { TrayMenuStore } from '../cart/tray-menu.store';
import { DishWords } from './cart-entry-request';

/** The question about two kitchens (board 61). Nothing is thrown away before the customer answers it. */
@Component({
  selector: 'tal-cross-restaurant-dialog',
  imports: [ButtonComponent],
  template: `
    <div class="px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] text-center md:pt-7">
      <span class="mx-auto mb-4 block h-1.5 w-11 rounded-full bg-line md:hidden" aria-hidden="true"></span>
      <div class="mb-4 flex items-center justify-center gap-4" aria-hidden="true">
        <span class="block size-20 overflow-hidden rounded-full bg-soft">
          @if (oldPhoto(); as url) {
            <img alt="" class="size-full object-cover" [src]="url" (error)="oldPhoto.set(null)" />
          }
        </span>
        <svg
          class="tal-icon-directional size-6 flex-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        >
          <path d="m9 5 7 7-7 7"></path>
        </svg>
        <span class="block size-20 overflow-hidden rounded-full bg-soft">
          @if (newPhoto(); as url) {
            <img alt="" class="size-full object-cover" [src]="url" (error)="newPhoto.set(null)" />
          }
        </span>
      </div>
      <h2 tabindex="-1" class="tal-display text-[1.625rem] outline-none">Start a new tray?</h2>
      <p class="mx-auto mt-1.5 max-w-80 break-words text-muted-ink">
        {{ holds() }} A tray holds one kitchen, so adding {{ dish?.dishName ?? 'this dish' }} empties it.
      </p>
      <div class="mt-4 grid gap-3">
        <tal-button class="tal-button--fluid" size="lg" (pressed)="answer('clear-and-add')">{{ startLabel }}</tal-button>
        <tal-button class="tal-button--fluid" size="lg" variant="secondary" (pressed)="answer('keep-current')">{{ keepLabel() }}</tal-button>
      </div>
    </div>
  `,
})
export class CrossRestaurantDialogComponent {
  private readonly dialogRef = inject<DialogRef<'clear-and-add' | 'keep-current'>>(DialogRef);
  private readonly cart = inject(CartStore);
  private readonly menus = inject(TrayMenuStore);
  protected readonly dish = inject<DishWords | null>(DIALOG_DATA, { optional: true });

  protected readonly newPhoto = signal(this.dish?.imageUrl ?? null);

  private readonly oldKitchen = computed(() => (this.cart.isEmpty() ? null : (this.cart.cart()?.restaurantName ?? null)));
  protected readonly holds = computed(() => {
    const kitchen = this.oldKitchen();
    const count = this.cart.totalItemCount();
    return kitchen
      ? `You have ${count === 1 ? '1 dish' : `${count} dishes`} from ${kitchen}.`
      : 'You have dishes from another kitchen.';
  });
  protected readonly keepLabel = computed(() => (this.oldKitchen() ? `Keep my ${this.oldKitchen()} tray` : 'Keep my tray'));
  protected readonly startLabel = this.dish ? `Start ${withArticle(this.dish.kitchenName)} tray` : 'Start a new tray';
  /** The first dish on the tray that has a photo. */
  protected readonly oldPhoto = linkedSignal(() => {
    const onTray = new Set(this.cart.items().map(({ productId }) => productId));
    return this.menus.menu()?.products.find(({ id, imageUrl }) => imageUrl && onTray.has(id))?.imageUrl ?? null;
  });

  constructor() {
    // The server says that there is a tray, so whoever comes back from signing in may not have it here yet.
    if (this.cart.isEmpty()) void this.cart.readAgain();
    effect(() => {
      const kitchen = this.cart.restaurantId();
      if (kitchen !== null) untracked(() => void this.menus.ensure(kitchen));
    });
  }

  protected answer(answer: 'clear-and-add' | 'keep-current'): void {
    this.dialogRef.close(answer);
  }
}

function withArticle(name: string): string {
  return `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;
}
