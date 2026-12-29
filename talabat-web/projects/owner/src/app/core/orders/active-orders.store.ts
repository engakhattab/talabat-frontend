import { DestroyRef, Injectable, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import {
  OrderFulfillmentStatus,
  OrdersApiService,
  OwnerActiveOrderResponse,
  OwnerOrderResponse,
  RestaurantsApiService,
} from '@talabat/api-owner';
import { createPollScheduler } from '@talabat/shared-util';
import { Observable, firstValueFrom, timeout } from 'rxjs';

import { OWNER_POLL_INTERVALS } from '../config/owner-poll-intervals';
import { isOwnerError } from '../errors/is-owner-error';
import { OwnerErrorCode } from '../errors/owner-error-code';
import { KitchenStore } from '../kitchen/kitchen.store';
import { ANSWER_TIMEOUT_MS } from '../reading/answer-timeout';
import { createLatestRead } from '../reading/latest-read';
import { KitchenStep } from './kitchen-step';
import { OrderStep } from './order-step';
import { OvertakenStep } from './overtaken-step';
import { RefusalOutcome } from './refusal-outcome';
import { RefusalReason } from './refusal-reason';
import { RefusalStep } from './refusal-step';

/** How long "Up to date again" stays (board 39). */
const BACK_MS = 5_000;

interface Board {
  /** Null until the first read of this kitchen succeeds. */
  readonly orders: readonly OwnerActiveOrderResponse[] | null;
  /** When `orders` were read. */
  readonly readAt: Date | null;
  /** When the reads began to fail. Null after a good one. */
  readonly failedAt: Date | null;
  /** The last read was the first good one after a failure, a few seconds ago. */
  readonly back: boolean;
}

const UNREAD: Board = { orders: null, readAt: null, failedAt: null, back: false };

/**
 * The active orders of this device's kitchen (specs/009 D13 to D15, D23, D31). It lives in `core`, because every page
 * shows whether the orders are up to date. The shell injects it, and it reads by itself from then on: at once for a
 * new kitchen, then every `ordersPollMs`, also in a hidden tab.
 *
 * It never works out what a step did. It sends the step and reads the board again, and only that read moves a ticket.
 */
@Injectable({ providedIn: 'root' })
export class ActiveOrdersStore {
  private readonly restaurantsApi = inject(RestaurantsApiService);
  private readonly ordersApi = inject(OrdersApiService);
  private readonly kitchens = inject(KitchenStore);

  /** A new kitchen starts with an unread board, so nobody ever sees the tickets of the other one. */
  private readonly board = linkedSignal<number | null, Board>({
    source: this.kitchens.activeId,
    computation: () => UNREAD,
  });
  private readonly runningSteps = signal<ReadonlySet<number>>(new Set());
  /** The orders whose last step failed, with the status they had then. */
  private readonly failedSteps = signal<ReadonlyMap<number, OrderFulfillmentStatus>>(new Map());

  private readonly scheduler = createPollScheduler({
    intervalMs: inject(OWNER_POLL_INTERVALS).ordersPollMs,
    poll: () => void this.read(),
    pollWhileHidden: true,
  });
  private readonly reads = createLatestRead();
  private backTimer: ReturnType<typeof setTimeout> | null = null;

  readonly orders = computed(() => this.board().orders);
  /** There is nothing to show, because no read has succeeded yet and the last one failed. */
  readonly unreadable = computed(() => this.board().orders === null && this.connectionLost());
  /** Set while the connection is lost: the time of the orders that are still shown, or of the first failure without any. */
  readonly staleSince = computed(() => {
    const { readAt, failedAt } = this.board();
    return failedAt === null ? null : (readAt ?? failedAt);
  });
  /** The orders are old or missing, so nothing on any page can be sent (D31). */
  readonly stale = computed(() => this.staleSince() !== null);
  readonly connectionLost = computed(() => this.board().failedAt !== null);
  readonly backAgain = computed(() => this.board().back);
  private readonly reconnectCount = signal(0);
  /** Goes up when the connection is back, so an open page knows that it has to read its own data again. */
  readonly reconnects = this.reconnectCount.asReadonly();
  readonly running = this.runningSteps.asReadonly();
  /** The orders whose last step didn't reach the server, or was refused, and that haven't moved since. */
  readonly failedOrders = computed<ReadonlySet<number>>(() => {
    const failed = this.failedSteps();
    const orders = this.orders() ?? [];
    return new Set(orders.filter((order) => failed.get(order.id) === order.fulfillmentStatus).map((order) => order.id));
  });

  constructor() {
    effect(() => {
      const kitchenId = this.kitchens.activeId();
      untracked(() => {
        this.stopReading();
        if (kitchenId !== null) void this.read();
      });
    });
    inject(DestroyRef).onDestroy(() => this.stopReading());
  }

  /** Reads the board now. Resolves when this read, or a newer one that replaced it, has its outcome. */
  read(): Promise<void> {
    const restaurantId = this.kitchens.activeId();
    if (restaurantId === null) return Promise.resolve();
    return this.reads.start(this.restaurantsApi.getActiveOrders({ restaurantId }), {
      next: (orders) => this.showOrders(orders),
      error: (error) => this.keepOldOrders(error),
    });
  }

  /**
   * Sends one step, then reads the board again. A second tap while it runs, and a tap on an old board, do nothing. A
   * step that failed is never repeated. Resolves with the order when somebody else was faster, otherwise with null.
   */
  async take(order: OwnerActiveOrderResponse, step: OrderStep): Promise<OvertakenStep | null> {
    if (this.runningSteps().has(order.id) || this.connectionLost()) return null;
    this.runningSteps.update((running) => new Set(running).add(order.id));
    this.setFailed(order, false);
    let overtaken: OvertakenStep | null = null;
    try {
      await firstValueFrom(this.send(order.id, step).pipe(timeout(ANSWER_TIMEOUT_MS)));
    } catch (error: unknown) {
      overtaken = await this.whoWasFaster(order, step, error);
      if (!overtaken) this.setFailed(order, true);
    }
    await this.showResult(order.id);
    return overtaken;
  }

  /**
   * Rejects an order, or cancels an accepted one, then reads the board again. The window that asks for it may
   * also do so while the board is old: trying again is the only way on from a failure there, and the server checks the
   * order anyway.
   */
  async refuse(order: OwnerActiveOrderResponse, step: RefusalStep, reason: RefusalReason): Promise<RefusalOutcome> {
    this.runningSteps.update((running) => new Set(running).add(order.id));
    let outcome: RefusalOutcome = { kind: 'done' };
    try {
      await firstValueFrom(this.sendRefusal(order.id, step, reason).pipe(timeout(ANSWER_TIMEOUT_MS)));
    } catch (error: unknown) {
      const overtaken = await this.whoWasFaster(order, step, error);
      outcome = overtaken ? { kind: 'overtaken', overtaken } : { kind: 'failed', error: isOwnerError(error) ? error : null };
    }
    await this.showResult(order.id);
    return outcome;
  }

  /** Reads the board. The step still runs until the board shows its result, so nobody can press it again in between. */
  private async showResult(orderId: number): Promise<void> {
    await this.read();
    this.runningSteps.update((running) => new Set([...running].filter((id) => id !== orderId)));
  }

  /** The order as somebody else has just changed it, or null when the step failed for another reason (D23). */
  private async whoWasFaster(order: OwnerActiveOrderResponse, step: KitchenStep, error: unknown): Promise<OvertakenStep | null> {
    const current = wasOvertaken(error) ? await this.readOrder(order.id) : null;
    return current && current.fulfillmentStatus !== order.fulfillmentStatus ? { step, order: current } : null;
  }

  private sendRefusal(orderId: number, step: RefusalStep, reason: RefusalReason): Observable<unknown> {
    return step === 'reject'
      ? this.ordersApi.rejectOrder({ orderId, rejectOrderRequest: reason })
      : this.ordersApi.cancelOrder({ orderId, cancelOrderRequest: reason });
  }

  private send(orderId: number, step: OrderStep): Observable<unknown> {
    switch (step) {
      case 'accept':
        return this.ordersApi.acceptOrder({ orderId });
      case 'start-cooking':
        return this.ordersApi.startPreparingOrder({ orderId });
      case 'ready':
        return this.ordersApi.markOrderReady({ orderId });
    }
  }

  private async readOrder(orderId: number): Promise<OwnerOrderResponse | null> {
    try {
      return await firstValueFrom(this.ordersApi.getOwnedOrder({ orderId }).pipe(timeout(ANSWER_TIMEOUT_MS)));
    } catch {
      return null;
    }
  }

  private setFailed(order: OwnerActiveOrderResponse, failed: boolean): void {
    this.failedSteps.update((current) => {
      const next = new Map(current);
      if (failed) next.set(order.id, order.fulfillmentStatus);
      else next.delete(order.id);
      return next;
    });
  }

  private showOrders(orders: readonly OwnerActiveOrderResponse[]): void {
    const before = this.board();
    const reconnected = before.failedAt !== null;
    const back = before.back || reconnected;
    this.board.set({ orders, readAt: new Date(), failedAt: null, back });
    if (reconnected) this.reconnectCount.update((count) => count + 1);
    if (back && this.backTimer === null) {
      this.backTimer = setTimeout(() => {
        this.backTimer = null;
        this.board.update((board) => ({ ...board, back: false }));
      }, BACK_MS);
    }
    this.scheduler.settled({ ok: true });
  }

  private keepOldOrders(error: unknown): void {
    this.clearBackTimer();
    // The read was refused because the session has ended, which is not a lost connection.
    if (this.kitchens.activeId() === null) return;
    this.board.update((board) => ({ ...board, failedAt: board.failedAt ?? new Date(), back: false }));
    this.scheduler.settled({ ok: false });
    // The kitchen may belong to someone else now. The list says so, and the shell asks again or leaves.
    if (isOwnerError(error) && error.code === OwnerErrorCode.RestaurantNotFound) this.kitchens.reload();
  }

  private stopReading(): void {
    this.reads.stop();
    this.scheduler.halt();
    this.clearBackTimer();
  }

  private clearBackTimer(): void {
    if (this.backTimer !== null) clearTimeout(this.backTimer);
    this.backTimer = null;
  }
}

function wasOvertaken(error: unknown): boolean {
  return (
    isOwnerError(error) &&
    (error.code === OwnerErrorCode.InvalidOrderFulfillmentStatusTransitionException ||
      error.code === OwnerErrorCode.ConcurrencyConflict)
  );
}
