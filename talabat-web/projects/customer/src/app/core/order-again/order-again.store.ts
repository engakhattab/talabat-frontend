import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { CartResponse, CatalogApiService, MenuResponse, OrderLineItemDto, OrdersApiService } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { filter, firstValueFrom, timeout } from 'rxjs';

import { NewTrayQuestion } from '../cart-entry/new-tray-question.service';
import { CartStore } from '../cart/cart.store';
import { AppErrorCode, isAppError } from '../errors/app-error';
import { adviceFor } from '../errors/error-advice';
import { closedSentence } from '../kitchen/closed-sentence';
import { UnansweredOrderStore } from '../placed-order/unanswered-order.store';

/** Nobody waits longer than this for something that is only read. */
const READ_TIMEOUT_MS = 8_000;

export interface OrderToRepeat {
  readonly id: number;
  readonly restaurantId: number;
  readonly restaurantName: string;
  /** The order's own page has them. For a row of the list they are read first. */
  readonly items?: readonly OrderLineItemDto[];
}

export interface OrderAgainNews {
  readonly title: string;
  readonly detail: string | null;
}

/** All of one dish, however many lines the order had for it. */
interface Dish {
  readonly id: number;
  readonly name: string;
  readonly quantity: number;
}

/** How many of each dish the tray was to hold when the connection got lost. */
interface Unfinished {
  readonly orderId: number;
  /** `null` when that tray did not exist yet. */
  readonly cartId: number | null;
  readonly goal: ReadonlyMap<number, number>;
  /** Whether dishes were on that tray since. Until then "empty" may only mean that the lost dish is still on its way. */
  sawDishes: boolean;
}

/**
 * "Order again" (specs/008, D16): puts the dishes of an old order on the tray at today's prices and opens the tray. It
 * never sends anything. It works in one go, from the page of an order and from the list, and for one customer: whoever
 * signs in next finds nothing of it.
 */
@Injectable({ providedIn: 'root' })
export class OrderAgainStore {
  private readonly auth = inject(AuthStore);
  private readonly cart = inject(CartStore);
  private readonly catalog = inject(CatalogApiService);
  private readonly orders = inject(OrdersApiService);
  private readonly question = inject(NewTrayQuestion);
  private readonly router = inject(Router);
  private readonly unanswered = inject(UnansweredOrderStore);

  private readonly runningState = signal<number | null>(null);
  private readonly problemState = signal<(OrderAgainNews & { readonly orderId: number }) | null>(null);
  private readonly missingState = signal<OrderAgainNews | null>(null);

  /** The order whose dishes are on their way to the tray. While there is one, no other can start. */
  readonly running = this.runningState.asReadonly();
  /** Why the last try changed nothing, or not everything. It belongs beside the button of that order, or on the tray when the customer went there in the meantime. */
  readonly problem = this.problemState.asReadonly();
  /** For the tray: what isn't on it, because the kitchen doesn't have it today. */
  readonly missing = this.missingState.asReadonly();

  /** Goes up when a customer or a page leaves, so a run that belongs to it stops before it changes anything. */
  private visit = 0;
  private unfinished: Unfinished | null = null;

  constructor() {
    const subject = computed(() => (this.auth.isAuthenticated() ? (this.auth.user()?.subject ?? null) : null));
    effect(() => {
      subject();
      untracked(() => this.forget());
    });
    effect(() => {
      if (this.cart.outdated() || this.cart.isMutating() || this.unfinished === null) return;
      if (!this.cart.isEmpty()) this.unfinished.sawDishes = true;
      // The tray was sent or emptied: whatever comes next is a new tray.
      else if (this.unfinished.sawDishes) this.unfinished = null;
    });
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(({ urlAfterRedirects }) => {
        // The tray is where a run leads anyway: it goes on for a customer who got there first.
        if (isTray(urlAfterRedirects) && this.runningState() !== null) return;
        this.visit += 1;
        this.runningState.set(null);
        this.problemState.set(null);
        if (!isTray(urlAfterRedirects)) this.missingState.set(null);
      });
  }

  async start(order: OrderToRepeat): Promise<void> {
    if (this.runningState() !== null || !this.auth.isAuthenticated()) return;
    const visit = this.visit;
    this.runningState.set(order.id);
    this.problemState.set(null);
    try {
      const problem = await this.run(order, this.whoIsHere(visit));
      if (problem && visit === this.visit) this.problemState.set({ ...problem, orderId: order.id });
    } finally {
      if (visit === this.visit) this.runningState.set(null);
    }
  }

  /** Resolves to why it didn't work, or to `null`: it did, the customer changed their mind, or they left. */
  private async run(order: OrderToRepeat, isHere: () => boolean): Promise<OrderAgainNews | null> {
    if (this.isSending()) return SENDING;

    let lines = order.items;
    if (!lines) {
      try {
        ({ items: lines } = await read(this.orders.getOrderDetails({ orderId: order.id })));
      } catch (error) {
        return couldNot('We couldn’t read this order', error);
      }
    }
    if (!isHere()) return null;

    const wanted = inOne(lines);
    let today = await this.readToday(order, wanted);
    if (!isHere()) return null;
    if ('title' in today) return today;

    await this.cart.settled();
    if (!isHere()) return null;
    if (!(await this.cart.readAgain())) return isHere() ? couldNot('We couldn’t read your tray', this.cart.error()) : null;
    if (!isHere()) return null;

    const onTray = this.cart.isEmpty() ? null : this.cart.restaurantId();
    const mayEmpty = onTray === order.restaurantId ? null : onTray;
    if (mayEmpty !== null) {
      const { menu, dishes } = today;
      const [first] = dishes;
      const answer = await this.question.ask({
        dishName: dishes.length === 1 && first ? first.name : 'these dishes',
        kitchenName: menu.restaurantName,
        imageUrl: menu.products.find(({ id, imageUrl }) => imageUrl && dishes.some((dish) => dish.id === id))?.imageUrl ?? null,
      });
      if (answer === 'keep-current' || !isHere()) return null;

      // The question may have been open for a while, and the answer empties a tray.
      today = await this.readToday(order, wanted);
      if (!isHere()) return null;
      if ('title' in today) return today;
    }
    if (this.isSending()) return SENDING;

    const { menu, dishes } = today;
    const { refused, error } = await this.cart.fillUp({
      restaurantId: order.restaurantId,
      mayEmpty,
      goal: (cart) => this.goalFor(order.id, dishes, cart),
    });
    if (!isHere()) return null;
    if (error) {
      if (error.code === AppErrorCode.CrossRestaurantCart) return { title: 'Your tray changed', detail: 'Please try again.' };
      if (error.code === AppErrorCode.RestaurantClosed || error.code === AppErrorCode.RestaurantInactive) {
        return { title: `${menu.restaurantName} has just stopped taking orders.`, detail: null };
      }
      return { title: 'We couldn’t finish your tray', detail: `${adviceFor(error)} No dish is added twice.` };
    }
    this.unfinished = null;
    const isAdded = ({ id }: Dish): boolean => dishes.some((dish) => dish.id === id) && !refused.has(id);
    if (!wanted.some(isAdded)) {
      return mayEmpty === null ? NOTHING_LEFT : { ...NOTHING_LEFT, detail: 'They ran out just now. Your tray is empty.' };
    }

    const missing = wanted.filter((dish) => !isAdded(dish)).map(({ name }) => name);
    this.missingState.set(missing.length > 0 ? notOnToday(missing) : null);
    if (isTray(this.router.url)) return null;
    if (!(await this.router.navigateByUrl('/cart').catch(() => false))) this.missingState.set(null);
    return null;
  }

  /** Which of the dishes the kitchen has now, or why there is nothing to add. */
  private async readToday(order: OrderToRepeat, wanted: readonly Dish[]): Promise<Today | OrderAgainNews> {
    let menu: MenuResponse;
    try {
      menu = await read(this.catalog.getRestaurantMenu({ restaurantId: order.restaurantId }));
    } catch (error) {
      return isAppError(error) && error.code === AppErrorCode.RestaurantNotFound
        ? { title: `${order.restaurantName} isn’t on Otlob any more`, detail: null }
        : couldNot('We couldn’t read today’s menu', error);
    }
    const closed = closedSentence(menu);
    if (closed !== null) return { title: closed, detail: null };

    const canCook = new Set(menu.products.filter(({ isAvailable }) => isAvailable).map(({ id }) => id));
    const dishes = wanted.filter(({ id }) => canCook.has(id));
    return dishes.length === 0 ? NOTHING_LEFT : { menu, dishes };
  }

  /**
   * What the tray holds when all of it is there. After a lost connection it is still the goal of the first try, so a
   * dish that had arrived isn't added again.
   */
  private goalFor(orderId: number, dishes: readonly Dish[], cart: CartResponse): ReadonlyMap<number, number> {
    const before = this.unfinished;
    const isSame = before?.orderId === orderId && cart.items.length > 0 && (before.cartId === null || before.cartId === cart.id);
    const goal = new Map(
      dishes.map(({ id, quantity }) => {
        const already = cart.items.find(({ productId }) => productId === id)?.quantity ?? 0;
        return [id, (isSame ? before.goal.get(id) : undefined) ?? already + quantity];
      }),
    );
    this.unfinished = { orderId, cartId: isSame ? before.cartId : cart.id, goal, sawDishes: cart.items.length > 0 };
    return goal;
  }

  /** While an order is on its way to the kitchen, or nobody knows whether it arrived, the tray stays as it is. */
  private isSending(): boolean {
    return this.cart.locked() || this.unanswered.exists();
  }

  private whoIsHere(visit: number): () => boolean {
    const subject = this.auth.user()?.subject;
    return () => visit === this.visit && this.auth.isAuthenticated() && this.auth.user()?.subject === subject;
  }

  private forget(): void {
    this.visit += 1;
    this.unfinished = null;
    this.runningState.set(null);
    this.problemState.set(null);
    this.missingState.set(null);
  }
}

interface Today {
  readonly menu: MenuResponse;
  /** What the customer had and the kitchen has today. Never empty. */
  readonly dishes: readonly Dish[];
}

const SENDING: OrderAgainNews = {
  title: 'We don’t know yet if your last order was sent',
  detail: 'Look for it in your orders, then try again in a moment.',
};
const NOTHING_LEFT: OrderAgainNews = {
  title: 'Nothing from this order is on today',
  detail: 'We put nothing on your tray.',
};

function isTray(url: string): boolean {
  return /^\/cart(?:[?#]|$)/.test(url);
}

function read<T>(answer: Parameters<typeof firstValueFrom<T>>[0]): Promise<T> {
  return firstValueFrom(answer.pipe(timeout(READ_TIMEOUT_MS)));
}

function couldNot(title: string, error: unknown): OrderAgainNews {
  return { title, detail: adviceFor(isAppError(error) ? error : null) };
}

function inOne(lines: readonly OrderLineItemDto[]): readonly Dish[] {
  const dishes = new Map<number, Dish>();
  for (const { productId: id, productName: name, quantity } of lines) {
    dishes.set(id, { id, name, quantity: quantity + (dishes.get(id)?.quantity ?? 0) });
  }
  return [...dishes.values()];
}

/** "Not on today" is true for a dish that ran out and for one that left the menu (board 63). */
function notOnToday(names: readonly string[]): OrderAgainNews {
  const list = new Intl.ListFormat('en').format(names);
  return {
    title: `${list} ${names.length === 1 ? 'isn’t' : 'aren’t'} on today`,
    detail: 'We put the rest on your tray, at today’s prices.',
  };
}
