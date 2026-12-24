import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MenuProductDto, MenuResponse, RestaurantOpenState } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';

import { CartStore } from '../../core/cart/cart.store';
import { DishWords } from '../../core/cart-entry/cart-entry-request';
import { CartEntryCoordinator } from '../../core/cart-entry/cart-entry-coordinator.service';
import { RememberedDishStore } from '../../core/cart-entry/remembered-dish.store';
import { AppError, AppErrorCode } from '../../core/errors/app-error';
import { closedHeading } from '../../core/kitchen/closed-heading';
import { isClosed } from '../../core/kitchen/open-state-copy';
import { firstNameOf } from '../../core/profile/first-name';
import { ProfileStore } from '../../core/profile/profile.store';

/** What the page tells the customer about the last tap, above the tray bar. */
export interface TrayNews {
  readonly good: boolean;
  readonly heading: string;
  readonly detail: string;
}

/** Whether the server refused something, so the menu on the screen may be out of date. */
export type TrayChange = 'done' | 'refused';

/**
 * Everything a tap in a kitchen can lead to: a dish on the tray, a trip to the sign-in page or to onboarding, the
 * question about two kitchens, or a sentence about why it did not work. One instance belongs to one kitchen page.
 */
@Injectable()
export class KitchenTrayStore {
  private readonly auth = inject(AuthStore);
  private readonly cart = inject(CartStore);
  private readonly coordinator = inject(CartEntryCoordinator);
  private readonly profile = inject(ProfileStore);
  private readonly remembered = inject(RememberedDishStore);
  private readonly router = inject(Router);

  private readonly newsState = signal<TrayNews | null>(null);
  readonly news = this.newsState.asReadonly();
  private readonly spokenState = signal('');
  /** The same for a screen reader, when the counter on the dish already shows it to everybody else. */
  readonly spoken = this.spokenState.asReadonly();

  private left = false;
  private lastStep: Promise<unknown> = Promise.resolve();

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.left = true));
  }

  quantityOf(productId: number): number {
    return this.cart.items().find((item) => item.productId === productId)?.quantity ?? 0;
  }

  /** One more of a dish. A guest's dish is remembered and the sign-in page opens. */
  add(menu: MenuResponse, dish: MenuProductDto): Promise<TrayChange> {
    return this.inTurn(async () => {
      this.clear();
      if (!this.auth.initialized()) await this.auth.initialize();

      // A change made in the tray beside this menu may still be on its way.
      await this.cart.settled();
      if (this.quantityOf(dish.id) > 0) return this.changeQuantity(dish, 1);

      const request = { restaurantId: menu.restaurantId, productId: dish.id, quantity: 1 };
      if (this.auth.isAuthenticated() && (await this.needsProfile())) {
        // Whoever left the kitchen while we were asking isn't pulled away from where they are now.
        if (this.left) return 'done';
        this.remembered.remember(request);
        await this.openOnboarding();
        return 'done';
      }

      const outcome = await this.coordinator.handle(request, wordsFor(menu, dish));
      if (outcome === 'authentication-started') await this.openSignIn();
      if (outcome === 'error') return this.refused(menu, dish);
      if (outcome === 'added' || outcome === 'conflict-resolved') this.speakQuantity(dish);
      return 'done';
    });
  }

  /** One less of a dish. A closed kitchen allows it too. */
  takeOff(dish: MenuProductDto): Promise<TrayChange> {
    return this.inTurn(async () => {
      // The tap before this one took the last.
      if (this.quantityOf(dish.id) === 0) return 'done';
      this.clear();
      return this.changeQuantity(dish, -1);
    });
  }

  /** Puts the dish a guest chose on the tray, now that they are back and signed in (specs/008, D7). */
  receiveRememberedDish(menu: MenuResponse): Promise<TrayChange> {
    return this.inTurn(async () => {
      if (this.remembered.peek()?.restaurantId !== menu.restaurantId) return 'done';
      if (await this.needsProfile()) {
        // It stays remembered: onboarding sends the customer back here. Unless they left while we were asking, or came
        // here with the Back button of that very form: sending them there again would be a trap.
        if (this.cameWithBack()) this.remembered.forget();
        else if (this.remembered.peek()) await this.openOnboarding();
        return 'done';
      }

      // From here on nobody remembers it, so a reload in the middle cannot send it twice.
      const chosen = this.remembered.take();
      if (chosen?.restaurantId !== menu.restaurantId) return 'done';

      const dish = menu.products.find((product) => product.id === chosen.productId);
      if (!dish) return this.tell('That dish isn’t on the menu any more', NOT_ADDED);
      if (isClosed(menu)) return this.tell(closedHeading(menu.restaurantName, menu.openState), NOT_ADDED);
      if (!dish.isAvailable) return this.tell(`${dish.name} ran out`, NOT_ADDED);

      const outcome = await this.coordinator.handle(chosen, wordsFor(menu, dish));
      if (outcome === 'error') return this.refused(menu, dish);
      if (outcome === 'added' || outcome === 'conflict-resolved') this.welcomeBack(dish);
      return 'done';
    });
  }

  /** Taps wait for each other, so two quick ones make two dishes and not one. */
  private inTurn(step: () => Promise<TrayChange>): Promise<TrayChange> {
    const turn = this.lastStep.then(step);
    this.lastStep = turn.catch(() => undefined);
    return turn;
  }

  private async changeQuantity(dish: MenuProductDto, step: 1 | -1): Promise<TrayChange> {
    if (await this.cart.changeQuantityBy(dish.id, step)) {
      this.speakQuantity(dish);
      return 'done';
    }

    this.cart.dismissNotice();
    this.tell('We couldn’t change your tray', 'Please try again in a moment.');
    return 'refused';
  }

  private async needsProfile(): Promise<boolean> {
    return (await this.profile.ensureLoaded()).kind === 'missing';
  }

  private cameWithBack(): boolean {
    return this.router.lastSuccessfulNavigation()?.trigger === 'popstate';
  }

  private async openOnboarding(): Promise<void> {
    await this.router.navigate(['/onboarding'], { queryParams: { returnUrl: this.router.url } });
  }

  private async openSignIn(): Promise<void> {
    try {
      await this.auth.signIn(this.router.url);
    } catch {
      this.remembered.forget();
      this.tell('We couldn’t open the sign-in page', 'Please try again in a moment.');
    }
  }

  private clear(): void {
    this.newsState.set(null);
    this.spokenState.set('');
  }

  private speakQuantity(dish: MenuProductDto): void {
    const quantity = this.quantityOf(dish.id);
    this.spokenState.set(quantity > 0 ? `On your tray: ${quantity} ${dish.name}` : `${dish.name} is off your tray`);
  }

  private welcomeBack(dish: MenuProductDto): void {
    const name = firstNameOf(this.profile.profile()?.fullName);
    const quantity = this.quantityOf(dish.id);
    this.newsState.set({
      good: true,
      heading: name ? `We kept your dish, ${name}` : 'We kept your dish',
      detail: `${quantity} ${dish.name} ${quantity === 1 ? 'is' : 'are'} on your tray`,
    });
  }

  private refused(menu: MenuResponse, dish: MenuProductDto): TrayChange {
    const error = this.coordinator.error();
    // This page says it in its own words, with the name of the dish.
    this.cart.dismissNotice();
    this.tell(...whyNot(error, menu, dish));
    return error?.isNetworkError ? 'done' : 'refused';
  }

  private tell(heading: string, detail: string): TrayChange {
    this.newsState.set({ good: false, heading, detail });
    return 'done';
  }
}

function wordsFor(menu: MenuResponse, dish: MenuProductDto): DishWords {
  return { dishName: dish.name, kitchenName: menu.restaurantName, imageUrl: dish.imageUrl };
}

const NOT_ADDED = 'It isn’t on your tray.';

function whyNot(error: AppError | null, menu: MenuResponse, dish: MenuProductDto): [heading: string, detail: string] {
  switch (error?.code) {
    case AppErrorCode.ProductUnavailable:
      return [`${dish.name} ran out`, NOT_ADDED];
    case AppErrorCode.RestaurantClosed:
      return [closedHeading(menu.restaurantName, RestaurantOpenState.OutsideOpeningHours), NOT_ADDED];
    case AppErrorCode.RestaurantInactive:
      return [closedHeading(menu.restaurantName, RestaurantOpenState.ClosedForNow), NOT_ADDED];
    default:
      return [
        `We couldn’t add ${dish.name}`,
        error?.isNetworkError ? 'Check your connection and try again.' : 'Please try again in a moment.',
      ];
  }
}
