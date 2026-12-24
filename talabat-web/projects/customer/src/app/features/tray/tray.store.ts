import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { CartLineItemDto, CheckoutApiService, RestaurantOpenState, UnavailableItemDto } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { firstValueFrom } from 'rxjs';

import { CartStore } from '../../core/cart/cart.store';
import { TrayMenuStore } from '../../core/cart/tray-menu.store';
import { DeliveryAddressStore } from '../../core/delivery-address/delivery-address.store';
import { AppErrorCode, isAppError, isUnclear } from '../../core/errors/app-error';
import { adviceFor } from '../../core/errors/error-advice';
import { OpenHours, isClosed, openStateWords } from '../../core/kitchen/open-state-copy';
import { PlacedOrderNoticeStore } from '../../core/placed-order/placed-order-notice.store';
import { UnansweredOrderStore } from '../../core/placed-order/unanswered-order.store';
import { ProfileStore } from '../../core/profile/profile.store';
import { TrayLine } from './tray-line';

/** What the button at the bottom of the tray is for now. Only one thing at a time stands between a tray and its kitchen. */
export type TrayStep =
  | { readonly kind: 'sending' }
  /** The kitchen takes no orders, or a dish has to go first: the words say which. */
  | { readonly kind: 'blocked'; readonly words: string }
  /** The amounts may be old, or nobody knows where to deliver: ask the server again. */
  | { readonly kind: 'try-again' }
  | { readonly kind: 'add-address' }
  /** `ready` is false while a change, the menu or the address is still on its way. */
  | { readonly kind: 'send'; readonly ready: boolean };

export interface TrayNews {
  readonly title: string;
  readonly detail?: string;
}

/** What the server said when it refused the tray. It knows better than a menu that was read a moment before. */
interface Refusal {
  readonly restaurantId: number | null;
  readonly missing: ReadonlySet<number>;
  /** The words of a kitchen that takes no orders, or `null` when that wasn't the reason. */
  readonly closed: OpenHours | null;
}

const NOTHING_REFUSED: Refusal = { restaurantId: null, missing: new Set(), closed: null };

/**
 * Sending the tray (specs/008, D8 to D11). The page and the column show this one store, so there is one sending, one
 * answer and one set of rules, wherever the customer taps.
 */
@Injectable({ providedIn: 'root' })
export class TrayStore {
  private readonly api = inject(CheckoutApiService);
  private readonly auth = inject(AuthStore);
  private readonly address = inject(DeliveryAddressStore);
  private readonly cart = inject(CartStore);
  private readonly menus = inject(TrayMenuStore);
  private readonly placedOrder = inject(PlacedOrderNoticeStore);
  private readonly profile = inject(ProfileStore);
  private readonly router = inject(Router);
  private readonly unanswered = inject(UnansweredOrderStore);

  private readonly lastRefusal = signal(NOTHING_REFUSED);
  /** What the server refused, as long as the tray is still from that kitchen. */
  private readonly refusal = computed(() =>
    this.lastRefusal().restaurantId === this.cart.restaurantId() ? this.lastRefusal() : NOTHING_REFUSED,
  );
  private readonly newsState = signal<TrayNews | null>(null);
  private readonly sentState = signal(false);

  readonly isSending = this.cart.locked;
  /** Nobody knows whether the last order arrived, so nothing may be sent until the customer has looked. */
  readonly isUnanswered = computed(() => !this.isSending() && this.unanswered.exists());
  /** The order arrived, but its page did not open. */
  readonly isSent = this.sentState.asReadonly();

  readonly news = computed<TrayNews | null>(() => this.newsState() ?? this.cart.notice());

  readonly lines = computed<readonly TrayLine[]>(() => {
    const menu = this.menus.menu();
    return this.cart.items().map((item) => {
      const dish = menu?.products.find(({ id }) => id === item.productId);
      return { item, photo: dish?.imageUrl ?? null, problem: this.problemOf(item, menu !== null, dish?.isAvailable) };
    });
  });
  private readonly missing = computed(() => this.lines().filter(({ problem }) => problem !== null));

  /** The hours of the kitchen while it takes no orders, or `null` while it does. */
  readonly closed = computed<OpenHours | null>(() => {
    const menu = this.menus.menu();
    return menu && isClosed(menu) ? menu : this.refusal().closed;
  });

  /** "Opens at 10:00 AM" or "Closed for now", while the kitchen takes no orders. */
  readonly closedWords = computed(() => {
    const closed = this.closed();
    return closed && (openStateWords(closed) ?? 'Closed');
  });

  /** "Changes when you take it off", while the total still has a dish that cannot be cooked. */
  readonly totalWords = computed(() => {
    const count = this.missing().length;
    if (count === 0) return 'Cash, at your door';
    return count === 1 ? 'Changes when you take it off' : 'Changes when you take them off';
  });

  readonly isBusy = computed(() => this.cart.isMutating() || this.cart.isReading() || this.menus.isReading());
  readonly addressFailed = computed(() => this.profile.state() === 'error');

  readonly step = computed<TrayStep>(() => {
    if (this.isSending()) return { kind: 'sending' };

    const closed = this.closedWords();
    if (closed !== null) return { kind: 'blocked', words: closed };

    const missing = this.missing();
    if (missing.length === 1) return { kind: 'blocked', words: `Take off ${missing[0]?.item.productName} to go on` };
    if (missing.length > 1) return { kind: 'blocked', words: `Take off ${missing.length} dishes to go on` };

    if (this.addressFailed() || (this.cart.outdated() && !this.isBusy())) return { kind: 'try-again' };
    if (this.profile.hasProfile() && this.address.selected() === null) return { kind: 'add-address' };
    return { kind: 'send', ready: !this.isBusy() && !this.cart.outdated() && this.address.selected() !== null };
  });

  /** The tray appears on the screen: read it and today's menu again (D10). */
  async open(): Promise<void> {
    if (this.isSending()) return;
    this.lastRefusal.set(NOTHING_REFUSED);
    this.newsState.set(null);
    this.sentState.set(false);
    this.cart.dismissNotice();
    await this.readAgain();
  }

  /** The tray belongs to a kitchen nobody asked about yet, because its first dish has just arrived. */
  meetKitchen(restaurantId: number): void {
    void this.menus.ensure(restaurantId);
  }

  /** The tray is empty. The next one may be from the same kitchen, much later. */
  leaveKitchen(): void {
    this.menus.forget();
  }

  async tryAgain(): Promise<void> {
    if (this.addressFailed()) await this.profile.retry();
    if (this.cart.outdated()) {
      this.cart.dismissNotice();
      await this.readAgain();
    }
  }

  async changeBy(line: TrayLine, step: 1 | -1): Promise<void> {
    if (this.isSending()) return;
    this.newsState.set(null);
    const isChanged = await this.cart.changeQuantityBy(line.item.productId, step);
    // The kitchen may know more than the menu on the screen.
    const kitchen = this.cart.restaurantId();
    if (!isChanged && kitchen !== null) await this.menus.read(kitchen);
  }

  async takeOff(line: TrayLine): Promise<void> {
    if (this.isSending()) return;
    this.newsState.set(null);
    const { productId } = line.item;
    await this.cart.removeItem(productId);
    this.lastRefusal.update((refusal) => ({ ...refusal, missing: new Set([...refusal.missing].filter((id) => id !== productId)) }));
  }

  /**
   * Sends the tray, once. The order is noted before the request goes out, and only a clear answer crosses the note
   * out: without one nobody can say whether the kitchen has it.
   */
  async send(): Promise<void> {
    const step = this.step();
    const door = this.address.selected();
    const customer = this.profile.profile();
    if (step.kind !== 'send' || !step.ready || !door || !customer || this.unanswered.exists()) return;

    const subject = this.auth.user()?.subject;
    const isStillHere = (): boolean => this.auth.isAuthenticated() && this.auth.user()?.subject === subject;

    this.newsState.set(null);
    this.unanswered.note(customer.id);
    await this.cart.whileLocked(async () => {
      let orderId: number;
      try {
        ({ orderId } = await firstValueFrom(this.api.checkout({ checkoutRequest: { deliveryAddressId: door.id } })));
      } catch (error: unknown) {
        if (isUnclear(error)) {
          // Once more: another tab may have crossed it out in the meantime.
          this.unanswered.note(customer.id);
          return;
        }
        this.unanswered.crossOut(customer.id);
        if (isStillHere()) this.refuse(error);
        return;
      }

      this.unanswered.crossOut(customer.id);
      if (isStillHere()) await this.arrived(orderId);
    });
  }

  /** The dishes stay on the screen until the order's page is there, so the tray never looks empty in between. */
  private async arrived(orderId: number): Promise<void> {
    this.address.forgetChoice();
    this.placedOrder.record(orderId);
    const opened = await this.router.navigateByUrl(`/orders/${orderId}`).catch(() => false);
    if (!opened) this.sentState.set(true);
    this.cart.applyEmptyCart();
  }

  private refuse(error: unknown): void {
    const code = isAppError(error) ? error.code : AppErrorCode.Unknown;
    const body = isAppError(error) ? error.rawError : undefined;
    const restaurantId = this.cart.restaurantId();

    if (code === AppErrorCode.RestaurantClosed || code === AppErrorCode.RestaurantInactive) {
      this.lastRefusal.set({ restaurantId, missing: new Set(), closed: this.hoursOfClosed(code) });
    } else if (isUnavailableResponse(body)) {
      this.lastRefusal.set({ restaurantId, missing: new Set(body.unavailableItems.map(({ productId }) => productId)), closed: null });
      this.newsState.set({ title: 'Nothing was sent', detail: 'Something on your tray ran out.' });
    } else {
      this.newsState.set({ title: 'Nothing was sent', detail: whyNothingWasSent(code) });
    }

    // Whatever it was, something here is older than what the server knows.
    void this.readAgain();
    if (this.profile.hasProfile()) void this.profile.refresh().catch(() => undefined);
  }

  /** The hours come from the menu on the screen; the one that is read next may not arrive. */
  private hoursOfClosed(code: AppErrorCode): OpenHours {
    const menu = this.menus.menu();
    return {
      openState: code === AppErrorCode.RestaurantInactive ? RestaurantOpenState.ClosedForNow : RestaurantOpenState.OutsideOpeningHours,
      opensAt: menu?.opensAt ?? '',
      closesAt: menu?.closesAt ?? '',
    };
  }

  private async readAgain(): Promise<void> {
    const known = this.cart.restaurantId();
    await Promise.all([this.cart.readAgain(), known === null ? undefined : this.menus.read(known)]);
    const kitchen = this.cart.restaurantId();
    if (kitchen !== null && kitchen !== known) await this.menus.read(kitchen);
  }

  private problemOf(item: CartLineItemDto, hasMenu: boolean, isAvailable: boolean | undefined): TrayLine['problem'] {
    if (hasMenu && isAvailable === undefined) return 'Not on the menu';
    return isAvailable === false || this.refusal().missing.has(item.productId) ? 'Ran out' : null;
  }
}

function whyNothingWasSent(code: AppErrorCode): string {
  if (code === AppErrorCode.AddressNotFound) return 'That address is gone. Please check where it goes.';
  if (code === AppErrorCode.CartExpired || code === AppErrorCode.CartNotActive || code === AppErrorCode.CartNotFound) {
    return 'Your tray was open too long. Please start a new one.';
  }
  return code === AppErrorCode.ConcurrencyConflict ? 'Your tray changed. Please look at it once more.' : adviceFor(null);
}

function isUnavailableResponse(value: unknown): value is { readonly unavailableItems: readonly UnavailableItemDto[] } {
  if (typeof value !== 'object' || value === null || !('unavailableItems' in value)) return false;
  const items: unknown = value.unavailableItems;
  return (
    Array.isArray(items) &&
    items.length > 0 &&
    items.every((item: unknown) => typeof item === 'object' && item !== null && 'productId' in item && typeof item.productId === 'number')
  );
}
