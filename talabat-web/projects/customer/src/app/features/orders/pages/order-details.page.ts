import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import {
  CancelOrderRequest,
  CancelOrderResponse,
  CancellationActor,
  CustomerOrderStatus,
  OrderDetailResponse,
  OrdersApiService,
} from '@talabat/api-customer';
import { ButtonComponent, DialogService, EmptyStateComponent, ErrorStateComponent, StageLineComponent } from '@talabat/shared-ui';
import { MoneyPipe, formatStageTime } from '@talabat/shared-util';

import { CUSTOMER_POLL_INTERVALS } from '../../../core/config/customer-poll-intervals';
import { doorOf, placeOf } from '../../../core/delivery-address/address-copy';
import { AppErrorCode, isAppError, isUnclear } from '../../../core/errors/app-error';
import { adviceFor } from '../../../core/errors/error-advice';
import { canOrderAgain } from '../../../core/order-again/can-order-again';
import { ActiveOrdersStore } from '../../../core/orders/active-orders.store';
import { agentName } from '../../../core/orders/agent-name';
import { injectFreshDelivery } from '../../../core/orders/fresh-delivery';
import { orderHeadline } from '../../../core/orders/order-headline';
import { orderStage } from '../../../core/orders/order-stage';
import { PlacedOrderNoticeStore } from '../../../core/placed-order/placed-order-notice.store';
import { injectWideLayout } from '../../../core/viewport/wide-layout';
import {
  CancelOrderDialogComponent,
  CancelOrderDialogData,
  CancelOrderOutcome,
} from '../components/cancel-order-dialog.component';
import { OrderAgainComponent } from '../components/order-again.component';
import { OrderDishesComponent } from '../components/order-dishes.component';
import { OrderReceiptComponent } from '../components/order-receipt.component';
import { OrderSceneComponent } from '../components/order-scene.component';
import { OrderTopRowComponent } from '../components/order-top-row.component';
import { orderDetailCopy } from '../copy/order-detail-copy';
import { orderStageLine } from '../copy/order-stage-line';
import { createPollScheduler } from '../../../core/polling/poll-scheduler';

type OrderView = 'loading' | 'loaded' | 'not-found' | 'failed';
type LoadMode = 'initial' | 'poll';

/**
 * One order (boards 62 to 65): the picture of where it is, and beside or below it the stages, the dishes and the money.
 * It is read again every `orderStatusPollMs` until nothing can change any more.
 */
@Component({
  selector: 'tal-order-details-page',
  imports: [
    ButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    MoneyPipe,
    OrderAgainComponent,
    OrderDishesComponent,
    OrderReceiptComponent,
    OrderSceneComponent,
    OrderTopRowComponent,
    RouterLink,
    StageLineComponent,
  ],
  host: { class: 'flex flex-1 flex-col' },
  template: `
    <p class="tal-visually-hidden" aria-live="polite">{{ announcement() }}</p>

    @switch (view()) {
      @case ('loading') {
        <tal-order-top-row [orderId]="orderId()" />
        <h1 class="tal-visually-hidden">Your order</h1>
        <p class="tal-visually-hidden" role="status">Loading your order</p>
        <div class="flex flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_30rem]" aria-hidden="true">
          <div class="grid flex-1 content-center justify-items-center gap-4 bg-soft p-6">
            <span class="h-9 w-64 max-w-full rounded-tal-xs bg-line"></span>
            <span class="h-4 w-40 rounded-tal-xs bg-line"></span>
            <span class="mt-6 size-53 rounded-full bg-line"></span>
          </div>
          <div class="grid content-start gap-4 p-5 md:p-7">
            <span class="h-3 rounded-full bg-line"></span>
            <span class="h-4 w-3/4 rounded-tal-xs bg-line"></span>
            <span class="h-4 w-1/2 rounded-tal-xs bg-line"></span>
            <span class="h-6 rounded-tal-xs bg-line"></span>
          </div>
        </div>
      }
      @case ('not-found') {
        <tal-order-top-row [orderId]="orderId()" />
        <h1 class="tal-visually-hidden">Your order</h1>
        <div class="mx-auto w-full max-w-xl p-5" role="alert">
          <tal-empty-state title="We can’t find this order" description="It may belong to another account.">
            <svg
              state-drawing
              width="48"
              height="48"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <path d="M5 3h14v18l-2.3-2-2.3 2-2.4-2-2.4 2-2.3-2L5 21zM9 8h6M9 12h6"></path>
            </svg>
          </tal-empty-state>
          <a class="tal-button tal-button--secondary mx-auto mt-4 flex w-fit no-underline" routerLink="/orders">See your orders</a>
        </div>
      }
      @case ('failed') {
        <tal-order-top-row [orderId]="orderId()" />
        <h1 class="tal-visually-hidden">Your order</h1>
        <div class="mx-auto w-full max-w-xl p-5">
          <tal-error-state title="We couldn’t load this order" [description]="advice()" (retry)="retry()" />
        </div>
      }
      @case ('loaded') {
        @if (receipt(); as order) {
          <tal-order-receipt [order]="order" />
        } @else if (order(); as order) {
          <div class="flex flex-1 flex-col md:grid md:grid-cols-[minmax(0,1fr)_22rem] xl:grid-cols-[minmax(0,1fr)_30rem]">
            <tal-order-scene [class.flex-1]="stage().ring !== 'ended'" [order]="order" [stale]="staleSince() !== null">
              <tal-order-top-row [orderId]="order.id" />
            </tal-order-scene>

            <section
              class="relative -mt-7 flex flex-col gap-4 rounded-t-tal-xl bg-canvas px-5 pt-5.5 pb-[calc(1.75rem+env(safe-area-inset-bottom))] md:mt-0 md:rounded-none md:px-7 md:pt-9 xl:px-10"
              [class.flex-1]="stage().ring === 'ended'"
              aria-label="Your order"
            >
              @if (justPlaced() && order.status === placedStatus) {
                <p
                  class="m-0 flex items-center gap-2.5 rounded-tal-md bg-mint-tint px-4 py-3 font-semibold text-mint-deep"
                  role="status"
                  data-testid="order-placed"
                >
                  <svg
                    class="size-5.5 flex-none"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2.2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="m5 12.5 4.5 4.5L19 7.5"></path>
                  </svg>
                  Order placed
                </p>
              }
              <div class="empty:hidden" role="status">
                @if (staleSince(); as time) {
                  <div class="flex items-center gap-3 rounded-tal-md bg-saffron-tint px-4 py-3">
                    <svg
                      class="size-6.5 flex-none"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      stroke-width="2"
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M12 4 21 20H3zM12 10v4.5M12 17v.3"></path>
                    </svg>
                    <div>
                      <p class="m-0 font-semibold">Not up to date since {{ time }}</p>
                      <p class="m-0 text-[0.8125rem]">Trying again by itself.</p>
                    </div>
                  </div>
                }
              </div>

              @if (!stage().isOver) {
                <tal-stage-line
                  class="block border-b border-line pb-4"
                  [class.grayscale]="staleSince() !== null"
                  [stages]="stageLine()"
                  [filled]="stage().segments"
                />
              }
              @if (order.status === onTheWayStatus) {
                <div class="flex items-center gap-3 rounded-tal-md bg-mint-tint px-4 py-3 text-mint-deep">
                  <svg
                    class="size-6.5 flex-none"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M5 6.5h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM14.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM6 9.5v5M18 9.5v5"></path>
                  </svg>
                  <div class="min-w-0 break-words">
                    <p class="m-0 font-semibold">Have {{ order.total | talMoney }} ready</p>
                    <p class="m-0 text-[0.8125rem]">You pay {{ agent() }} in cash.</p>
                  </div>
                </div>
              }

              <div>
                <h2 class="m-0 mb-2.5 text-[0.9375rem] font-semibold break-words">{{ dishesTitle() }}</h2>
                <tal-order-dishes [order]="order" [totalLabel]="totalLabel()" />
              </div>

              @if (!stage().isOver) {
                <div class="flex items-start gap-2.5 text-[0.8125rem] text-muted-ink">
                  <svg
                    class="size-5 flex-none"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="2"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM14.5 9.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z"></path>
                  </svg>
                  <div class="min-w-0 break-words">
                    <p class="m-0 font-semibold text-ink">{{ door() }}</p>
                    <p class="m-0">{{ place() }}</p>
                  </div>
                </div>
              }

              @if (order.status === placedStatus) {
                <div>
                  <tal-button
                    class="tal-button--fluid"
                    #cancelButton
                    data-testid="cancel-order"
                    size="lg"
                    variant="secondary"
                    (pressed)="openCancel()"
                    >Cancel this order</tal-button
                  >
                  <p class="mt-2 text-center text-[0.8125rem] break-words text-muted-ink">
                    Free until {{ order.restaurantName }} says yes.
                  </p>
                </div>
              }
              @if (stage().isOver) {
                <div class="mt-auto grid gap-3 md:mt-2">
                  @if (canRepeat()) {
                    <tal-order-again [order]="order" />
                  }
                  @if (stage().ring === 'ended') {
                    <a
                      class="tal-button tal-button--size-lg no-underline"
                      [class]="canRepeat() ? 'tal-button--secondary' : 'tal-button--primary'"
                      routerLink="/restaurants"
                      >Back to the market</a
                    >
                  }
                </div>
              }
            </section>
          </div>
        }
      }
    }
  `,
})
export class OrderDetailsPage {
  readonly orderIdParam = input.required<string>({ alias: 'orderId' });

  private readonly ordersApi = inject(OrdersApiService);
  private readonly activeOrders = inject(ActiveOrdersStore);
  private readonly dialog = inject(DialogService);
  private readonly placedOrderNotice = inject(PlacedOrderNoticeStore);
  private readonly isWide = injectWideLayout();
  private readonly cancelButton = viewChild('cancelButton', { read: ElementRef<HTMLElement> });
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  /** `null` for a link that names no order. */
  protected readonly orderId = computed(() => {
    const id = Number(this.orderIdParam());
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  protected readonly view = signal<OrderView>('loading');
  protected readonly order = signal<OrderDetailResponse | null>(null);
  protected readonly advice = signal('');
  /** The order was sent a moment ago. Said once. */
  protected readonly justPlaced = signal(false);
  /** For screen readers: a new status, never the first one. */
  protected readonly announcement = signal('');
  /** When the server last answered, and whether it failed to since. */
  private readonly lastAnswer = signal<Date | null>(null);
  private readonly refreshFailed = signal(false);
  private generation = 0;

  private readonly poller = createPollScheduler({
    intervalMs: inject(CUSTOMER_POLL_INTERVALS).orderStatusPollMs,
    poll: () => void this.load('poll'),
  });

  protected readonly placedStatus = CustomerOrderStatus.Placed;
  protected readonly onTheWayStatus = CustomerOrderStatus.OnTheWay;

  private readonly isFresh = injectFreshDelivery(this.order);
  /** Delivered more than two hours ago, or nobody knows when: no longer news, only a receipt (specs/008, D15). */
  protected readonly receipt = computed(() => {
    const order = this.order();
    return order?.status === CustomerOrderStatus.Delivered && !this.isFresh() ? order : null;
  });
  protected readonly canRepeat = computed(() => this.about(canOrderAgain) ?? false);
  protected readonly staleSince = computed(() =>
    this.refreshFailed() ? formatStageTime(this.lastAnswer()?.toISOString()) : null,
  );

  protected readonly stage = computed(() => {
    const order = this.order();
    return orderStage(order ?? { status: CustomerOrderStatus.Placed });
  });
  protected readonly stageLine = computed(() => this.about(orderStageLine) ?? []);
  protected readonly agent = computed(() => this.about(agentName) ?? 'your agent');
  protected readonly door = computed(() => this.about(({ deliveryAddress }) => doorOf(deliveryAddress)));
  protected readonly place = computed(() => this.about(({ deliveryAddress }) => placeOf(deliveryAddress)));
  protected readonly dishesTitle = computed(() =>
    this.stage().ring === 'ended' ? 'What you ordered' : `From ${this.order()?.restaurantName}`,
  );
  protected readonly totalLabel = computed(() => {
    if (this.stage().ring === 'ended') return 'Total';
    return this.stage().isOver ? 'You paid' : 'You pay in cash';
  });

  constructor() {
    // A late answer is for nobody: the strip has asked for itself by then.
    inject(DestroyRef).onDestroy(() => (this.generation += 1));
    effect(() => {
      const id = this.orderId();
      untracked(() => {
        this.justPlaced.set(id !== null && this.placedOrderNotice.consume(id));
        void this.load('initial');
      });
    });
    effect(() => {
      // The green screen turns into a receipt by itself. It runs before the render, so the lost focus is still there.
      if (this.receipt() === null) return;
      const page = this.element.nativeElement;
      if (page.contains(page.ownerDocument.activeElement)) this.focusHeadlineAfterRender();
    });
  }

  protected retry(): void {
    void this.load('initial');
  }

  /** Polling goes on while the question is open, so it notices when the kitchen says yes. */
  protected openCancel(): void {
    const config = {
      ariaLabel: 'Cancel this order?',
      // The safe answer, "Keep it", has the focus.
      autoFocus: 'marked' as const,
      data: { order: this.order.asReadonly(), submit: (request: CancelOrderRequest) => this.cancel(request) },
    };
    const sheet = this.isWide()
      ? this.dialog.openModal<void, CancelOrderDialogData, CancelOrderDialogComponent>(CancelOrderDialogComponent, {
          ...config,
          maxWidth: '27rem',
        })
      : this.dialog.openSheet<void, CancelOrderDialogData, CancelOrderDialogComponent>(CancelOrderDialogComponent, config);
    sheet.closed.subscribe(() => {
      // The button that opened the sheet goes away with the next render, and the focus with it.
      if (this.order()?.status !== CustomerOrderStatus.Placed) this.focusHeadlineAfterRender();
    });
  }

  private async cancel(cancelOrderBody: CancelOrderRequest): Promise<CancelOrderOutcome> {
    const orderId = this.orderId();
    if (orderId === null) return 'refused';
    try {
      const answer = await firstValueFrom(this.ordersApi.cancelOrder({ orderId, cancelOrderBody }));
      if (!(await this.load('poll'))) this.believe(answer);
      return 'cancelled';
    } catch (error) {
      if (isUnclear(error)) {
        // Maybe it arrived, maybe not: only the order itself knows.
        if (!(await this.load('poll'))) return 'unknown';
        return this.order()?.cancelledBy === CancellationActor.Customer ? 'cancelled' : 'not-yet';
      }
      const code = isAppError(error) ? error.code : null;
      if (code !== AppErrorCode.OrderNoLongerCancellable && code !== AppErrorCode.ConcurrencyConflict) return 'refused';
      await this.load('poll');
      return code === AppErrorCode.OrderNoLongerCancellable ? 'too-late' : 'conflict';
    }
  }

  /** The server cancelled the order, but it couldn't be read after that. */
  private believe({ orderId, status, reasonCode, cancelledAt }: CancelOrderResponse): void {
    this.order.update((order) =>
      order?.id === orderId
        ? {
            ...order,
            status,
            reasonCode,
            cancelledBy: CancellationActor.Customer,
            timeline: { ...order.timeline, endedAt: cancelledAt },
          }
        : order,
    );
    const cancelled = this.order();
    if (cancelled) this.activeOrders.heard(cancelled);
  }

  /** Reads the order, and returns whether the page now shows a new answer. */
  private async load(mode: LoadMode): Promise<boolean> {
    const generation = ++this.generation;
    if (mode === 'initial') {
      this.poller.halt();
      this.order.set(null);
      this.refreshFailed.set(false);
      this.announcement.set('');
      this.view.set('loading');
    }

    const orderId = this.orderId();
    if (orderId === null) {
      this.view.set('not-found');
      return false;
    }

    try {
      const order = await firstValueFrom(this.ordersApi.getOrderDetails({ orderId }));
      if (generation !== this.generation) return false;

      const previous = this.order();
      if (previous && previous.status !== order.status) this.announcement.set(inOneBreath(order));
      this.keepKeyboardOnPage(order);
      this.order.set(order);
      this.activeOrders.heard(order);
      this.lastAnswer.set(new Date());
      this.refreshFailed.set(false);
      this.view.set('loaded');
      this.poller.settled({ ok: true, keepPolling: !orderStage(order).isOver });
      return true;
    } catch (error) {
      if (generation !== this.generation) return false;

      const code = isAppError(error) ? error.code : null;
      const isGone = code === AppErrorCode.OrderNotFound || code === AppErrorCode.ProfileNotCreated;
      if (this.order() !== null && !isGone) {
        this.refreshFailed.set(true);
        this.poller.settled({ ok: false, keepPolling: true });
        return false;
      }

      this.poller.halt();
      this.order.set(null);
      this.advice.set(adviceFor(isAppError(error) ? error : null));
      this.view.set(isGone ? 'not-found' : 'failed');
      return false;
    }
  }

  private about<T>(tell: (order: OrderDetailResponse) => T): T | null {
    const order = this.order();
    return order && tell(order);
  }

  /** A poll never moves the focus. But when it takes away the button that has it, the keyboard goes on at the headline. */
  private keepKeyboardOnPage(next: OrderDetailResponse): void {
    const cancel = this.cancelButton()?.nativeElement;
    if (next.status === CustomerOrderStatus.Placed || !cancel?.contains(cancel.ownerDocument.activeElement)) return;
    this.focusHeadlineAfterRender();
  }

  /** Only where the focus got lost: it is never taken from another control. */
  private focusHeadlineAfterRender(): void {
    const page = this.element.nativeElement;
    afterNextRender(
      () => {
        if (page.ownerDocument.activeElement !== page.ownerDocument.body) return;
        page.querySelector<HTMLElement>('h1[tabindex]')?.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
}

/** The headline and the line under it, as one announcement. */
function inOneBreath(order: OrderDetailResponse): string {
  const headline = orderHeadline(order);
  const detail = orderDetailCopy(order);
  if (detail === null) return headline;
  return `${headline}${/[.!?]$/.test(headline) ? '' : '.'} ${detail}`;
}
