import { DestroyRef, Injectable, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { ProductRequest, ProductResponse, ProductsApiService } from '@talabat/api-owner';
import { Observable, firstValueFrom, timeout } from 'rxjs';

import { isOwnerError } from '../../core/errors/is-owner-error';
import { OwnerErrorCode } from '../../core/errors/owner-error-code';
import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { ANSWER_TIMEOUT_MS } from '../../core/reading/answer-timeout';
import { SaveOutcome } from './save-outcome';
import { UndoOffer } from './undo-offer';

const UNDO_SECONDS = 10;

/**
 * The menu of the chosen kitchen, as long as its page is open (specs/009 D24 to D26). Nothing is assumed: a dish changes
 * only when the server has confirmed it, and a change that failed is never repeated by the app.
 */
@Injectable()
export class MenuStore {
  private readonly api = inject(ProductsApiService);
  private readonly kitchens = inject(KitchenStore);
  private readonly destroyRef = inject(DestroyRef);

  private readonly menu = resource({
    params: () => this.kitchens.activeId() ?? undefined,
    loader: ({ params: restaurantId }) => answer(this.api.getProducts({ restaurantId })),
  });
  /** Null while the menu is not known. */
  readonly dishes = computed<readonly ProductResponse[] | null>(() => (this.menu.hasValue() ? this.menu.value() : null));
  readonly failed = computed(() => this.menu.error() !== undefined);

  private readonly offer = signal<UndoOffer | null>(null);
  readonly undo = this.offer.asReadonly();

  /** A dish that was just switched stays where it was until the undo ends, so nothing moves under a finger. */
  readonly groups = computed(() => {
    const undo = this.offer();
    const isOff = (dish: ProductResponse): boolean => (undo?.dishId === dish.id ? undo.on : !dish.isAvailable);
    const dishes = this.dishes() ?? [];
    return { off: dishes.filter(isOff), on: dishes.filter((dish) => !isOff(dish)) };
  });

  private readonly runningIds = signal<ReadonlySet<number>>(new Set());
  private readonly failedIds = signal<ReadonlySet<number>>(new Set());
  /** The dishes whose switch waits for the server, and those whose last switch failed. */
  readonly running = this.runningIds.asReadonly();
  readonly failedSwitches = this.failedIds.asReadonly();

  /** Something went wrong that no dish or form on the page can say. */
  readonly problem = signal<string | null>(null);
  /** The last change, for a screen reader: the others see it. */
  readonly news = signal('');

  private countdown: ReturnType<typeof setInterval> | undefined;

  constructor() {
    this.destroyRef.onDestroy(() => clearInterval(this.countdown));
    // What was said about the dishes of one kitchen means nothing in another.
    effect(() => {
      this.kitchens.activeId();
      untracked(() => {
        this.endUndo();
        this.failedIds.set(new Set());
        this.problem.set(null);
        this.news.set('');
      });
    });
  }

  reload(): void {
    this.menu.reload();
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
    this.problem.set(null);
    this.failedIds.update((ids) => without(ids, dish.id));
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
      this.menu.update((menu) => menu?.map((entry) => (entry.id === dish.id ? { ...entry, isAvailable: on } : entry)));
      if (offered) this.endUndo();
      else if (!isUndo) this.offerUndo({ dishId: dish.id, name: dish.name, on });
      this.news.set(isUndo ? `${dish.name} is ${on ? 'on' : 'off'} again` : '');
      return true;
    }
    if (isGone(error)) {
      this.lose(dish);
    } else {
      this.failedIds.update((ids) => new Set(ids).add(dish.id));
      if (offered) this.offerUndo(offered);
    }
    return false;
  }

  /** Adds a dish, or changes the one with this id. */
  async save(dishId: number | null, product: ProductRequest): Promise<SaveOutcome> {
    const restaurantId = this.kitchens.activeId();
    if (restaurantId === null) return { kind: 'failed', invalid: false };
    this.problem.set(null);
    try {
      const saved = await answer(
        dishId === null
          ? this.api.addProduct({ restaurantId, productRequest: product })
          : this.api.updateProduct({ restaurantId, productId: dishId, productRequest: product }),
      );
      if (this.isStill(restaurantId)) {
        this.menu.update((menu) => menu && withDish(menu, saved));
        this.news.set(dishId === null ? `${saved.name} is on the menu` : `${saved.name} is saved`);
      }
      return { kind: 'saved', dishId: saved.id };
    } catch (error) {
      const code = isOwnerError(error) ? error.code : OwnerErrorCode.Unknown;
      if (code === OwnerErrorCode.DuplicateProduct) return { kind: 'duplicate' };
      if (dishId !== null && code === OwnerErrorCode.ProductNotFound) {
        if (this.isStill(restaurantId)) this.lose({ id: dishId, name: product.name });
        return { kind: 'gone' };
      }
      return { kind: 'failed', invalid: code === OwnerErrorCode.ValidationFailed };
    }
  }

  /** Deletes a dish for good. False when the server didn't confirm it. */
  async remove(dish: ProductResponse): Promise<boolean> {
    const restaurantId = this.kitchens.activeId();
    if (restaurantId === null) return false;
    this.problem.set(null);
    try {
      await answer(this.api.removeProduct({ restaurantId, productId: dish.id }));
    } catch (error) {
      // Somebody else deleted it already, which is what the person wanted.
      if (!isGone(error)) return false;
    }
    if (this.isStill(restaurantId)) {
      this.menu.update((menu) => menu?.filter((entry) => entry.id !== dish.id));
      if (this.offer()?.dishId === dish.id) this.endUndo();
      this.news.set(`${dish.name} is deleted`);
    }
    return true;
  }

  /** The answer came too late: the page is closed, or shows another kitchen. */
  private isStill(restaurantId: number): boolean {
    return !this.destroyRef.destroyed && this.kitchens.activeId() === restaurantId;
  }

  /** Somebody else deleted the dish. The rest of the menu may be old too. */
  private lose(dish: Pick<ProductResponse, 'id' | 'name'>): void {
    if (this.offer()?.dishId === dish.id) this.endUndo();
    this.problem.set(`${dish.name} isn’t on the menu any more.`);
    this.menu.reload();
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
