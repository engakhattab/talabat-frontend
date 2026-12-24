import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  AddCartItemRequest,
  CartApiService,
  CartLineItemDto,
  CartResponse,
} from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';
import { AppError, AppErrorCode, isAppError, isUnclear } from '../errors/app-error';
import { adviceFor } from '../errors/error-advice';

export type CartStatusState = 'uninitialized' | 'loading' | 'loaded' | 'error';

export type CartNoticeKind =
  | 'product-unavailable'
  | 'restaurant-closed'
  | 'cart-expired'
  | 'cart-not-active'
  | 'invalid-quantity'
  | 'cart-item-not-found'
  | 'network'
  | 'general';

export interface CartNotice {
  readonly kind: CartNoticeKind;
  readonly title: string;
  readonly detail?: string;
}

export type AddItemOutcome =
  | { readonly kind: 'added' }
  | { readonly kind: 'conflict' }
  | { readonly kind: 'error'; readonly error: AppError };

/** What a tray has to hold in the end, however much of it is there already. */
export interface TrayGoal {
  readonly restaurantId: number;
  /** The kitchen whose dishes the customer agreed to give up, or `null` when nobody asked. */
  readonly mayEmpty: number | null;
  /** How many of each dish, given what the server has now. */
  readonly goal: (cart: CartResponse) => ReadonlyMap<number, number>;
}

export interface FillUpOutcome {
  /** The dishes the kitchen turned out not to have. */
  readonly refused: ReadonlySet<number>;
  /** Why it stopped before the end, or `null`. */
  readonly error: AppError | null;
}

export type ConflictResolution = 'clear-and-add' | 'keep-current';

/**
 * The tray of the signed-in customer, as the server knows it (its API calls it a cart). Every change waits for the one
 * before it, and the answer to each is a whole cart: nothing here adds up a price.
 */
@Injectable({ providedIn: 'root' })
export class CartStore {
  private readonly cartApi = inject(CartApiService);
  private readonly auth = inject(AuthStore);

  private readonly statusState = signal<CartStatusState>('uninitialized');
  private readonly cartState = signal<CartResponse | null>(null);
  private readonly errorState = signal<AppError | null>(null);
  private readonly noticeState = signal<CartNotice | null>(null);
  private readonly changesState = signal(0);
  private readonly readsState = signal(0);
  private readonly outdatedState = signal(false);
  private readonly lockedState = signal(false);
  private readonly conflictAddRequestState = signal<AddCartItemRequest | null>(null);

  private loadGeneration = 0;
  /** Goes up with every sign-out, so an answer for the customer before cannot reach the next one. */
  private session = 0;
  private reading: Promise<boolean> | null = null;
  private mutationQueue: Promise<unknown> = Promise.resolve();

  readonly status = this.statusState.asReadonly();
  readonly cart = this.cartState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly notice = this.noticeState.asReadonly();
  /** Whether at least one change is still on its way to the server or back. */
  readonly isMutating = computed(() => this.changesState() > 0);
  readonly isReading = computed(() => this.readsState() > 0);
  /** The answer to a change or to a read got lost, so the amounts on the screen may be old. */
  readonly outdated = this.outdatedState.asReadonly();
  /** While the tray is being sent nothing on it may change. */
  readonly locked = this.lockedState.asReadonly();
  readonly conflictAddRequest = this.conflictAddRequestState.asReadonly();

  readonly items = computed<CartLineItemDto[]>(() => this.cartState()?.items ?? []);
  readonly total = computed(() => this.cartState()?.total ?? null);
  readonly totalItemCount = computed(() =>
    this.cartState()?.items.reduce((sum, item) => sum + item.quantity, 0) ?? 0,
  );
  readonly isEmpty = computed(() => (this.cartState()?.items.length ?? 0) === 0);
  readonly restaurantId = computed(() => this.cartState()?.restaurantId ?? null);

  constructor() {
    // Track only the auth state. loadCart()/reset() read and write the store's own signals; run them
    // untracked so a status change (loading → error/loaded) cannot re-trigger this effect (#56).
    effect(() => {
      const isAuthenticated = this.auth.isAuthenticated();
      untracked(() => {
        if (isAuthenticated) {
          void this.loadCart();
        } else {
          this.reset();
        }
      });
    });
  }

  loadCart(): Promise<boolean> {
    return this.reload();
  }

  /** Reads the tray again. Resolves to whether the screen now shows what the server has. */
  reload(preserveNotice = false): Promise<boolean> {
    const reading = this.read(preserveNotice).finally(() => {
      if (this.reading === reading) this.reading = null;
    });
    this.reading = reading;
    return reading;
  }

  /** The same for a page that opens: a read that is already under way is as good as a new one. */
  readAgain(): Promise<boolean> {
    return this.reading ?? this.reload(true);
  }

  /** Resolves when every change asked for until now has its answer. */
  async settled(): Promise<void> {
    await this.mutationQueue;
  }

  /** Runs `send` while nobody can change the tray. The tray of the next customer is another one, and never locked by it. */
  async whileLocked<T>(send: () => Promise<T>): Promise<T> {
    const session = this.session;
    this.lockedState.set(true);
    try {
      return await send();
    } finally {
      if (session === this.session) this.lockedState.set(false);
    }
  }

  private async read(preserveNotice: boolean): Promise<boolean> {
    if (!this.auth.isAuthenticated()) return false;

    const generation = ++this.loadGeneration;
    if (this.statusState() !== 'loaded') {
      this.statusState.set('loading');
    }
    this.errorState.set(null);

    this.readsState.update((reads) => reads + 1);
    try {
      const cart = await firstValueFrom(this.cartApi.getCart());
      // Something newer arrived while this was on its way.
      if (generation !== this.loadGeneration) return this.isCurrent();
      this.applyCart(cart, preserveNotice);
    } catch (err) {
      if (generation !== this.loadGeneration) return this.isCurrent();
      const appError = err as AppError;
      if (this.cartState() === null) {
        this.errorState.set(appError);
        this.statusState.set('error');
      } else {
        this.outdatedState.set(true);
        if (!preserveNotice || this.noticeState() === null) {
          this.noticeState.set({
            kind: appError.isNetworkError ? 'network' : 'general',
            title: 'Your tray may be out of date',
            detail: adviceFor(appError),
          });
        }
      }
    } finally {
      this.readsState.update((reads) => reads - 1);
    }
    return this.isCurrent();
  }

  private isCurrent(): boolean {
    return this.statusState() === 'loaded' && !this.outdatedState();
  }

  async addItem(request: AddCartItemRequest): Promise<AddItemOutcome> {
    if (!this.auth.isAuthenticated()) return { kind: 'error', error: refusal(401, 'Not authenticated') };
    if (this.lockedState()) return { kind: 'error', error: refusal(409, 'The tray is being sent') };
    if (this.conflictAddRequestState() !== null) return { kind: 'conflict' };

    let conflict = false;
    const error = await this.change(
      () => firstValueFrom(this.cartApi.addCartItem({ addCartItemRequest: request })),
      (refused) => {
        conflict = refused.code === AppErrorCode.CrossRestaurantCart;
        if (conflict) this.conflictAddRequestState.set(request);
        return conflict;
      },
    );
    if (conflict) return { kind: 'conflict' };
    return error ? { kind: 'error', error } : { kind: 'added' };
  }

  /** Answers the question about two kitchens. Resolves to what happened to the dish, or to nothing if it was kept out. */
  async resolveConflict(choice: ConflictResolution): Promise<AddItemOutcome | undefined> {
    const pending = this.conflictAddRequestState();
    this.conflictAddRequestState.set(null);
    if (choice === 'keep-current' || pending === null) return undefined;

    const error = await this.change(async () => {
      await firstValueFrom(this.cartApi.clearCart());
      this.applyEmptyCart();
      return firstValueFrom(this.cartApi.addCartItem({ addCartItemRequest: pending }));
    });
    return error ? { kind: 'error', error } : { kind: 'added' };
  }

  /**
   * Adds what is missing for a goal, as one change: nothing else gets in between, and nothing goes on for the next
   * customer. It counts what the server has before it adds, so running it again after a lost answer doubles nothing.
   */
  async fillUp({ restaurantId, mayEmpty, goal }: TrayGoal): Promise<FillUpOutcome> {
    const session = this.session;
    const refused = new Set<number>();
    const inTime = <T>(answer: T): T => {
      if (session !== this.session) throw refusal(401, 'Another customer');
      return answer;
    };

    const error = await this.change(
      async () => {
        let cart = inTime(await firstValueFrom(this.cartApi.getCart()));
        if (cart.items.length > 0 && cart.restaurantId !== restaurantId) {
          if (cart.restaurantId !== mayEmpty) throw { ...refusal(409, 'Another kitchen'), code: AppErrorCode.CrossRestaurantCart };
          inTime(await firstValueFrom(this.cartApi.clearCart()));
          this.applyEmptyCart();
          cart = { ...cart, id: null, items: [] };
        }
        const before = new Map(cart.items.map(({ productId, quantity }) => [productId, quantity]));
        for (const [productId, wanted] of goal(cart)) {
          const quantity = wanted - (before.get(productId) ?? 0);
          if (quantity < 1) continue;
          try {
            const addCartItemRequest = { restaurantId, productId, quantity };
            cart = inTime(await firstValueFrom(this.cartApi.addCartItem({ addCartItemRequest })));
            this.applyChangedCart(cart);
          } catch (refusedDish) {
            if (!isNotOnMenu(refusedDish)) throw refusedDish;
            inTime(refused.add(productId));
          }
        }
        return null;
      },
      (failed) => {
        if (isUnclear(failed)) this.distrust();
        return true;
      },
    );
    return { refused, error };
  }

  /**
   * One more or one less of a dish. The number is worked out when its turn comes, so two taps on two places that show
   * the same dish make two. Resolves to whether it worked.
   */
  async changeQuantityBy(productId: number, step: 1 | -1): Promise<boolean> {
    const error = await this.change(async () => {
      const quantity = this.items().find((item) => item.productId === productId)?.quantity ?? 0;
      return quantity === 0 ? null : this.putQuantity(productId, quantity + step);
    });
    return error === null;
  }

  async removeItem(productId: number): Promise<void> {
    await this.change(() => this.putQuantity(productId, 0));
  }

  private putQuantity(productId: number, quantity: number): Promise<CartResponse> {
    return firstValueFrom(
      quantity < 1
        ? this.cartApi.removeCartItem({ productId })
        : this.cartApi.updateCartItemQuantity({ productId, updateCartItemRequest: { quantity } }),
    );
  }

  /**
   * Every change goes through here: in its turn, never while the tray is being sent, and never into the tray of the
   * next customer. Resolves to why it did not work, or to `null`. `isHandled` may take a refusal over.
   */
  private async change(
    ask: () => Promise<CartResponse | null>,
    isHandled: (error: AppError) => boolean = () => false,
  ): Promise<AppError | null> {
    if (this.lockedState()) return refusal(409, 'The tray is being sent');
    const session = this.session;
    const inTime = (): boolean => session === this.session;

    this.changesState.update((changes) => changes + 1);
    try {
      const cart = await this.enqueue(async () => {
        if (!inTime()) throw refusal(401, 'Another customer');
        if (this.lockedState()) throw refusal(409, 'The tray is being sent');
        return ask();
      });
      if (!inTime()) return refusal(401, 'Another customer');
      if (cart) this.applyChangedCart(cart);
      return null;
    } catch (err) {
      const error = err as AppError;
      if (inTime() && !isHandled(error)) this.handleMutationError(error);
      return error;
    } finally {
      if (inTime()) this.changesState.update((changes) => changes - 1);
    }
  }

  /** Maybe only the answer got lost: ask what is on the tray before anybody trusts its amounts. */
  private distrust(): void {
    this.outdatedState.set(true);
    void this.reload(true);
  }

  reset(): void {
    this.session += 1;
    this.loadGeneration += 1;
    this.statusState.set('uninitialized');
    this.cartState.set(null);
    this.errorState.set(null);
    this.noticeState.set(null);
    this.changesState.set(0);
    this.lockedState.set(false);
    this.outdatedState.set(false);
    this.conflictAddRequestState.set(null);
  }

  /** For whoever tells the customer about the last change in their own words. */
  dismissNotice(): void {
    this.noticeState.set(null);
  }

  private enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const run = this.mutationQueue.then(operation);
    this.mutationQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  /** The answer to a change. A load that started before it has older news, so it may not overwrite this one. */
  private applyChangedCart(cart: CartResponse): void {
    this.loadGeneration += 1;
    this.applyCart(cart);
  }

  private applyCart(cart: CartResponse, keepNotice = false): void {
    this.cartState.set(cart);
    this.statusState.set('loaded');
    this.errorState.set(null);
    this.outdatedState.set(false);
    if (!keepNotice) {
      this.noticeState.set(null);
    }
  }

  /** The order was sent, or the server let go of the tray: nothing is on it any more. */
  applyEmptyCart(): void {
    this.loadGeneration += 1;
    const current = this.cartState();
    this.cartState.set({
      id: null,
      customerId: current?.customerId ?? 0,
      restaurantId: null,
      restaurantName: null,
      status: 'Empty',
      items: [],
      total: { amount: 0, currency: 'EGP' },
    });
    this.statusState.set('loaded');
    this.outdatedState.set(false);
    this.errorState.set(null);
  }

  private handleMutationError(error: AppError): void {
    const paused = error.code === AppErrorCode.RestaurantInactive;
    switch (error.code) {
      case AppErrorCode.ProductUnavailable:
        this.noticeState.set({ kind: 'product-unavailable', title: 'That dish ran out' });
        void this.reload(true);
        break;
      case AppErrorCode.RestaurantClosed:
      case AppErrorCode.RestaurantInactive:
        this.noticeState.set({
          kind: 'restaurant-closed',
          title: paused ? 'The kitchen isn’t taking orders for now' : 'The kitchen has closed',
          detail: 'Your tray is kept as it was.',
        });
        break;
      case AppErrorCode.CartExpired:
      case AppErrorCode.CartNotActive:
      case AppErrorCode.CartNotFound:
        this.applyEmptyCart();
        this.noticeState.set({
          kind: error.code === AppErrorCode.CartExpired ? 'cart-expired' : 'cart-not-active',
          title: error.code === AppErrorCode.CartExpired ? 'Your tray was open too long' : 'That tray is closed',
          detail: 'Please start a new one.',
        });
        break;
      case AppErrorCode.InvalidQuantity:
        this.noticeState.set({ kind: 'invalid-quantity', title: 'Your tray can’t hold that many' });
        void this.reload(true);
        break;
      case AppErrorCode.CartItemNotFound:
        this.noticeState.set({ kind: 'cart-item-not-found', title: 'That dish was off your tray already' });
        void this.reload(true);
        break;
      default:
        this.noticeState.set({
          kind: error.isNetworkError ? 'network' : 'general',
          title: 'We couldn’t change your tray',
          detail: adviceFor(error),
        });
        if (isUnclear(error)) {
          this.distrust();
        }
        break;
    }
  }
}

/** The kitchen has no such dish now: it ran out, or it left the menu. */
function isNotOnMenu(error: unknown): boolean {
  if (!isAppError(error)) return false;
  return error.code === AppErrorCode.ProductUnavailable || (error.status === 404 && error.code !== AppErrorCode.RestaurantNotFound);
}

function refusal(status: number, title: string): AppError {
  return { status, code: AppErrorCode.Unknown, title, isNetworkError: false };
}
