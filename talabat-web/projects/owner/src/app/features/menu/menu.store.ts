import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { ProductRequest, ProductResponse, ProductsApiService } from '@talabat/api-owner';
import { Observable, firstValueFrom, timeout } from 'rxjs';

import { isOwnerError } from '../../core/errors/is-owner-error';
import { OwnerErrorCode } from '../../core/errors/owner-error-code';
import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { ANSWER_TIMEOUT_MS } from '../../core/reading/answer-timeout';
import { createLatestRead } from '../../core/reading/latest-read';
import { SaveOutcome } from './save-outcome';
import { UndoOffer } from './undo-offer';

const UNDO_SECONDS = 10;

interface KnownMenu {
  readonly kitchenId: number;
  readonly dishes: readonly ProductResponse[];
}

/**
 * The menu of the chosen kitchen (specs/009 D24 to D26). Nothing is assumed: a dish changes only when the server has
 * confirmed it, a change that failed is never repeated by the app, and after a failure the menu is read again, because the
 * answer may have been lost on the way back.
 *
 * It outlives its page, so an undo goes on and a late failure is still there when the person comes back. The page
 * reads the menu on every visit.
 */
@Injectable({ providedIn: 'root' })
export class MenuStore {
  private readonly api = inject(ProductsApiService);
  private readonly kitchens = inject(KitchenStore);

  private readonly known = signal<KnownMenu | null>(null);
  /** The last menu that was read. Null while the menu of this kitchen is not known. */
  readonly dishes = computed(() => {
    const known = this.known();
    return known !== null && known.kitchenId === this.kitchens.activeId() ? known.dishes : null;
  });
  private readonly reads = createLatestRead();
  private readonly isReading = signal(false);
  private readonly readFailed = signal(false);
  readonly reading = this.isReading.asReadonly();
  /** There is nothing to show. A later read that fails leaves the last menu (D31). */
  readonly unreadable = computed(() => this.readFailed() && this.dishes() === null);

  private readonly offer = signal<UndoOffer | null>(null);
  readonly undo = this.offer.asReadonly();
  readonly kitchenId = this.kitchens.activeId;

  /** A dish that was just switched stays where it was until the undo ends, so nothing moves under a finger. */
  readonly groups = computed(() => {
    const undo = this.offer();
    const isOff = (dish: ProductResponse): boolean => (undo?.dishId === dish.id ? undo.on : !dish.isAvailable);
    const dishes = this.dishes() ?? [];
    return { off: dishes.filter(isOff), on: dishes.filter((dish) => !isOff(dish)) };
  });

  private readonly runningIds = signal<ReadonlySet<number>>(new Set());
  private readonly failedIds = signal<ReadonlySet<number>>(new Set());
  /** What each of the failed switches asked for. */
  private readonly failedStates = new Map<number, boolean>();
  /** The dishes whose switch waits for the server, and those whose last switch failed. */
  readonly running = this.runningIds.asReadonly();
  readonly failedSwitches = this.failedIds.asReadonly();

  private readonly lastProblem = signal<string | null>(null);
  private readonly lastNews = signal('');
  /** Something went wrong that no dish or form on the page can say. */
  readonly problem = this.lastProblem.asReadonly();
  /** The last change, for a screen reader: the others see it. */
  readonly news = this.lastNews.asReadonly();

  /** The dishes this device deleted, so nobody is told that they are missing. */
  private readonly deletedIds = new Set<number>();

  private countdown: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.reads.stop();
      clearInterval(this.countdown);
    });
    // What was said about the dishes of one kitchen means nothing in another.
    effect(() => {
      this.kitchens.activeId();
      untracked(() => {
        this.endUndo();
        this.forgetMessages();
      });
    });
  }

  read(): void {
    const restaurantId = this.kitchens.activeId();
    this.readFailed.set(false);
    this.isReading.set(restaurantId !== null);
    if (restaurantId === null) {
      this.reads.stop();
      return;
    }
    void this.reads.start(this.api.getProducts({ restaurantId }), {
      next: (dishes) => {
        this.isReading.set(false);
        this.known.set({ kitchenId: restaurantId, dishes });
        this.settleWith(dishes);
      },
      error: () => {
        this.isReading.set(false);
        this.readFailed.set(true);
      },
    });
  }

  /** The person has left the page and read what it said. What fails from now on is kept for the next visit. */
  forgetMessages(): void {
    this.failedStates.clear();
    this.failedIds.set(new Set());
    this.lastProblem.set(null);
    this.lastNews.set('');
  }

  /** The address names a dish that is not on the menu. */
  missing(dishId: number): void {
    if (!this.deletedIds.has(dishId) && this.lastProblem() === null) this.lastProblem.set('That dish isn’t on the menu any more.');
  }

  /** A change of this kitchen's menu failed after its form or window was closed. */
  missed(restaurantId: number | null, words: string): void {
    if (this.isStill(restaurantId)) this.lastProblem.set(words);
  }

  /**
   * Turns a dish on or off, and offers ten seconds to undo it. For the dish of a running offer this is the undo itself, from
   * the strip or from its own switch. False when the server didn't confirm it.
   */
  async turn(dish: Pick<ProductResponse, 'id' | 'name'>, on: boolean): Promise<boolean> {
    const restaurantId = this.kitchens.activeId();
    if (restaurantId === null || this.runningIds().has(dish.id)) return false;

    const isUndo = this.offer()?.dishId === dish.id;
    // The time stands still, or the dish could move while the server answers.
    if (isUndo) clearInterval(this.countdown);
    this.lastProblem.set(null);
    this.clearFailure(dish.id);
    this.runningIds.update((ids) => new Set(ids).add(dish.id));

    const request = { restaurantId, productId: dish.id };
    let error: unknown;
    try {
      await answer<unknown>(on ? this.api.markProductAvailable(request) : this.api.markProductUnavailable(request));
    } catch (reason) {
      error = reason ?? new Error('unknown');
    }
    this.runningIds.update((ids) => without(ids, dish.id));
    if (!this.isStill(restaurantId)) return error === undefined;

    const offer = this.offer();
    const offered = offer?.dishId === dish.id ? offer : null;
    if (error === undefined) {
      this.change((menu) => menu.map((entry) => (entry.id === dish.id ? { ...entry, isAvailable: on } : entry)));
      if (offered) this.endUndo();
      else if (!isUndo) this.offerUndo({ dishId: dish.id, name: dish.name, on });
      this.lastNews.set(isUndo ? `${dish.name} is ${on ? 'on' : 'off'} again` : '');
      return true;
    }
    if (isGone(error)) {
      this.lose(dish);
    } else {
      this.failedStates.set(dish.id, on);
      this.failedIds.update((ids) => new Set(ids).add(dish.id));
      if (offered) this.offerUndo(offered);
      this.read();
    }
    return false;
  }

  /** Adds a dish, or changes the one with this id. */
  async save(dishId: number | null, product: ProductRequest): Promise<SaveOutcome> {
    const restaurantId = this.kitchens.activeId();
    if (restaurantId === null) return { kind: 'failed', invalid: false };
    this.lastProblem.set(null);
    try {
      const saved = await answer(
        dishId === null
          ? this.api.addProduct({ restaurantId, productRequest: product })
          : this.api.updateProduct({ restaurantId, productId: dishId, productRequest: product }),
      );
      if (this.isStill(restaurantId)) {
        this.change((menu) => withDish(menu, saved));
        this.lastNews.set(dishId === null ? `${saved.name} is on the menu` : `${saved.name} is saved`);
      }
      return { kind: 'saved', dishId: saved.id };
    } catch (error) {
      const code = isOwnerError(error) ? error.code : OwnerErrorCode.Unknown;
      if (dishId !== null && code === OwnerErrorCode.ProductNotFound) {
        if (this.isStill(restaurantId)) this.lose({ id: dishId, name: this.nameOf(dishId) ?? product.name });
        return { kind: 'gone' };
      }
      if (this.isStill(restaurantId)) this.read();
      if (code === OwnerErrorCode.DuplicateProduct) return { kind: 'duplicate' };
      return { kind: 'failed', invalid: code === OwnerErrorCode.ValidationFailed };
    }
  }

  /** Deletes a dish for good. False when the server didn't confirm it. */
  async remove(dish: ProductResponse): Promise<boolean> {
    const restaurantId = this.kitchens.activeId();
    if (restaurantId === null) return false;
    this.lastProblem.set(null);
    try {
      await answer(this.api.removeProduct({ restaurantId, productId: dish.id }));
    } catch (error) {
      // Somebody else deleted it already, which is what the person wanted.
      if (!isGone(error)) {
        if (this.isStill(restaurantId)) this.read();
        return false;
      }
    }
    if (this.isStill(restaurantId)) {
      this.deletedIds.add(dish.id);
      this.drop(dish.id);
      this.lastNews.set(`${dish.name} is deleted`);
    }
    return true;
  }

  /** Otherwise the answer came too late: this device is for another kitchen now, or the session has ended. */
  private isStill(restaurantId: number | null): boolean {
    return restaurantId !== null && this.kitchens.activeId() === restaurantId;
  }

  private nameOf(dishId: number): string | undefined {
    return this.dishes()?.find((dish) => dish.id === dishId)?.name;
  }

  /** Applies what the server has just confirmed. A read that began before it could undo it, so it begins again. */
  private change(apply: (dishes: readonly ProductResponse[]) => readonly ProductResponse[]): void {
    this.known.update((known) => known && { ...known, dishes: apply(known.dishes) });
    if (this.isReading()) this.read();
  }

  private drop(dishId: number): void {
    if (this.offer()?.dishId === dishId) this.endUndo();
    this.change((dishes) => dishes.filter((dish) => dish.id !== dishId));
  }

  /** A switch did go through although it seemed to fail, or somebody else has switched the dish. */
  private settleWith(dishes: readonly ProductResponse[]): void {
    const isOn = new Map(dishes.map((dish) => [dish.id, dish.isAvailable]));
    const offer = this.offer();
    if (offer && isOn.get(offer.dishId) !== offer.on && !this.runningIds().has(offer.dishId)) this.endUndo();
    for (const [id, asked] of this.failedStates) {
      if (isOn.get(id) === asked) this.clearFailure(id);
    }
  }

  private clearFailure(dishId: number): void {
    this.failedStates.delete(dishId);
    this.failedIds.update((ids) => without(ids, dishId));
  }

  /** Somebody else deleted the dish. The rest of the menu may be old too. */
  private lose(dish: Pick<ProductResponse, 'id' | 'name'>): void {
    this.lastProblem.set(`${dish.name} isn’t on the menu any more.`);
    this.drop(dish.id);
    this.read();
  }

  /** A new offer replaces the one before it, whose dish then goes to its place. */
  private offerUndo(offer: Omit<UndoOffer, 'secondsLeft'>): void {
    this.endUndo();
    this.offer.set({ ...offer, secondsLeft: UNDO_SECONDS });
    this.countdown = setInterval(() => {
      const now = this.offer();
      if (now && now.secondsLeft > 1) this.offer.set({ ...now, secondsLeft: now.secondsLeft - 1 });
      else this.endUndo();
    }, 1000);
  }

  private endUndo(): void {
    clearInterval(this.countdown);
    this.offer.set(null);
  }
}

function answer<T>(call: Observable<T>): Promise<T> {
  return firstValueFrom(call.pipe(timeout(ANSWER_TIMEOUT_MS)));
}

function isGone(error: unknown): boolean {
  return isOwnerError(error) && error.code === OwnerErrorCode.ProductNotFound;
}

function without(ids: ReadonlySet<number>, id: number): ReadonlySet<number> {
  return new Set([...ids].filter((entry) => entry !== id));
}

/** The menu with this dish in it, by name as the server sends it. The others keep their order. */
function withDish(menu: readonly ProductResponse[], dish: ProductResponse): ProductResponse[] {
  if (menu.some((entry) => entry.id === dish.id && entry.name === dish.name)) {
    return menu.map((entry) => (entry.id === dish.id ? dish : entry));
  }
  const others = menu.filter((entry) => entry.id !== dish.id);
  const next = others.findIndex((entry) => entry.name.localeCompare(dish.name, 'en', { sensitivity: 'base' }) > 0);
  const at = next < 0 ? others.length : next;
  return [...others.slice(0, at), dish, ...others.slice(at)];
}
