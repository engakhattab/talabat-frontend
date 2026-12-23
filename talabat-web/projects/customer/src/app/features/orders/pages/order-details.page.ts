import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import {
  CancellationActor,
  CancelOrderRequest,
  CustomerOrderStatus,
  OrderDetailResponse,
  OrdersApiService,
} from '@talabat/api-customer';
import {
  ButtonComponent,
  DialogService,
  ErrorStateComponent,
  SpinnerComponent,
  StatusChipComponent,
} from '@talabat/shared-ui';
import { formatDateTime, MoneyPipe } from '@talabat/shared-util';

import { CUSTOMER_POLL_INTERVALS } from '../../../core/config/customer-poll-intervals';
import { PlacedOrderNoticeStore } from '../../../core/placed-order/placed-order-notice.store';

import {
  CancelOrderDialogComponent,
  CancelOrderDialogData,
  CancelOrderOutcome,
} from '../components/cancel-order-dialog.component';
import { OrderTimelineComponent } from '../components/order-timeline.component';
import { orderReasonCopy } from '../copy/order-reason-copy';
import { ORDER_STATUS_COPY } from '../copy/order-status-copy';
import { createPollScheduler } from '../polling/poll-scheduler';
import { AppError, AppErrorCode, isAppError } from '../../../core/errors/app-error';

type OrderViewState = 'loading' | 'loaded' | 'error';
type LoadMode = 'initial' | 'poll';

const CANCELLED_BY_COPY: Readonly<Record<CancellationActor, string>> = {
  [CancellationActor.Customer]: 'You cancelled this order',
  [CancellationActor.Restaurant]: 'The restaurant',
  [CancellationActor.Admin]: 'Otlob',
  [CancellationActor.System]: 'Cancelled automatically',
};

/**
 * Order details (spec D16): status timeline, restaurant, items, address and total, polled every
 * `orderStatusPollMs` until the *Customer Order Status* is terminal (spec D13).
 */
@Component({
  selector: 'tal-order-details-page',
  imports: [
    ButtonComponent,
    ErrorStateComponent,
    MoneyPipe,
    OrderTimelineComponent,
    RouterLink,
    SpinnerComponent,
    StatusChipComponent,
  ],
  template: `
    <div class="mx-auto w-full max-w-2xl">
      <h1 class="font-display text-[1.75rem] leading-[2.125rem] font-bold text-ink">
        Order Details
      </h1>

      <p class="tal-visually-hidden" aria-live="polite">{{ announcement() }}</p>

      @if (justPlaced()) {
        <div
          class="mt-3 rounded-tal-md border border-action bg-hibiscus-tint px-3 py-2"
          role="status"
          data-testid="order-placed"
        >
          <p class="text-sm font-semibold text-ink">Order placed</p>
          <p class="mt-0.5 text-xs text-muted-ink">
            Thanks! The restaurant has your order. Follow its progress below.
          </p>
        </div>
      }

      @switch (viewState()) {
        @case ('loading') {
          <div class="mt-6 grid min-h-56 place-items-center rounded-tal-md bg-white shadow-tal-sm">
            <tal-spinner label="Loading your order" />
          </div>
        }
        @case ('error') {
          <div class="mt-6">
            <tal-error-state
              [title]="errorTitle()"
              [description]="errorDetail()"
              [retryLabel]="canRetry() ? 'Try again' : null"
              (retry)="retry()"
            />
          </div>
        }
        @case ('loaded') {
          @if (order(); as order) {
            @if (refreshFailed()) {
              <p
                role="status"
                class="mt-4 rounded-tal-md border border-line bg-soft px-3 py-2 text-sm text-ink"
              >
                Couldn't refresh the status. We'll keep trying.
              </p>
            }

            <section
              class="mt-6 rounded-tal-md border border-line bg-white p-4 shadow-tal-sm"
              aria-label="Order details"
            >
              <div class="flex flex-wrap items-start justify-between gap-3">
                <div class="min-w-0">
                  <h2 class="text-lg font-semibold text-ink">
                    Order <span class="font-mono text-base font-semibold">#{{ order.id }}</span>
                  </h2>
                  <p class="mt-0.5 break-words text-sm font-medium text-ink">{{ order.restaurantName }}</p>
                  <p class="mt-0.5 text-sm text-muted-ink">Placed {{ placedAt() }}</p>
                </div>
                <div class="flex flex-wrap items-center gap-2">
                  <tal-status-chip [label]="statusCopy().label" [tone]="statusCopy().tone" />
                  <span class="rounded-tal-md bg-hibiscus-tint px-2 py-1 text-xs font-medium text-action">
                    Cash on Delivery
                  </span>
                </div>
              </div>

              <div class="mt-4 border-t border-line pt-4">
                <h3 class="tal-visually-hidden">Order status</h3>
                @if (stopped()) {
                  <div
                    data-testid="order-stopped-card"
                    class="rounded-tal-md border border-hibiscus bg-hibiscus-tint p-4"
                  >
                    <p class="m-0 text-base font-semibold text-hibiscus">{{ statusCopy().label }}</p>
                    <dl class="m-0 mt-2 text-sm text-ink">
                      @if (cancelledByCopy(); as who) {
                        <div class="flex flex-wrap gap-x-2">
                          <dt class="text-muted-ink">Cancelled by</dt>
                          <dd class="m-0">{{ who }}</dd>
                        </div>
                      }
                      @if (reasonCopy(); as reason) {
                        <div class="flex flex-wrap gap-x-2">
                          <dt class="text-muted-ink">Reason</dt>
                          <dd data-testid="order-reason" class="m-0">{{ reason }}</dd>
                        </div>
                      }
                    </dl>
                  </div>
                } @else {
                  <tal-order-timeline
                    [status]="order.status"
                    [placedAt]="order.placedAt"
                    [deliveryAgentAssigned]="order.deliveryAgentAssigned"
                    [reasonCode]="order.reasonCode"
                  />
                }
              </div>

              <div class="mt-4 border-t border-line pt-3">
                <h3 class="text-base font-semibold text-ink">Delivery address</h3>
                <p class="mt-1 text-sm text-ink">
                  {{ order.deliveryAddress.street }}
                </p>
                <p class="text-xs text-muted-ink">
                  Building {{ order.deliveryAddress.buildingNumber }}
                  @if (order.deliveryAddress.floor !== null) {
                    · Floor {{ order.deliveryAddress.floor }}
                  }
                  · {{ order.deliveryAddress.city }}
                </p>
              </div>

              <ul class="mt-4 list-none space-y-3 border-t border-line p-0 pt-3" role="list">
                @for (item of order.items; track item.productName) {
                  <li class="flex items-baseline justify-between gap-3">
                    <div class="min-w-0">
                      <p class="break-words text-sm font-medium text-ink">{{ item.productName }}</p>
                      <p class="text-xs text-muted-ink">
                        {{ item.quantity }} × {{ item.unitPrice | talMoney }}
                      </p>
                    </div>
                    <p class="shrink-0 text-sm font-semibold text-ink">
                      {{ item.lineTotal | talMoney }}
                    </p>
                  </li>
                }
              </ul>

              <dl class="mt-4 border-t border-line pt-3">
                <div class="flex items-center justify-between gap-3">
                  <dt class="text-sm font-semibold text-ink">Total</dt>
                  <dd class="text-[1.125rem] leading-6 font-bold text-ink">
                    <span class="tal-visually-hidden">Total:</span>
                    {{ order.total | talMoney }}
                  </dd>
                </div>
              </dl>
            </section>

            @if (order.status === placedStatus) {
              <div class="mt-4 flex justify-end">
                <tal-button data-testid="cancel-order" variant="destructive" (pressed)="openCancel()">
                  Cancel order
                </tal-button>
              </div>
            }

            <div class="mt-4 flex flex-col gap-2 sm:flex-row sm:justify-between">
              <a routerLink="/orders" class="tal-button tal-button--secondary no-underline">
                Back to orders
              </a>
              <a routerLink="/restaurants" class="tal-button tal-button--secondary no-underline">
                Back to restaurants
              </a>
            </div>
          }
        }
      }
    </div>
  `,
})
export class OrderDetailsPage {
  readonly orderIdParam = input.required<string>({ alias: 'orderId' });

  private readonly ordersApi = inject(OrdersApiService);
  private readonly pollIntervals = inject(CUSTOMER_POLL_INTERVALS);
  private readonly dialog = inject(DialogService);

  private readonly viewStateState = signal<OrderViewState>('loading');
  private readonly orderState = signal<OrderDetailResponse | null>(null);
  private readonly errorState = signal<AppError | null>(null);
  private readonly refreshFailedState = signal(false);
  private readonly announcementState = signal('');
  private generation = 0;

  private readonly poller = createPollScheduler({
    intervalMs: this.pollIntervals.orderStatusPollMs,
    poll: () => void this.load(this.orderId(), 'poll'),
  });

  readonly viewState = this.viewStateState.asReadonly();
  readonly order = this.orderState.asReadonly();
  readonly refreshFailed = this.refreshFailedState.asReadonly();
  /** Polite live-region text: set only when a poll returns a different status (spec D14). */
  readonly announcement = this.announcementState.asReadonly();

  readonly orderId = signal<number | null>(null);

  private readonly placedOrderNotice = inject(PlacedOrderNoticeStore);
  /** The success moment after checkout (spec D10): shown once, for the order just placed. */
  protected readonly justPlaced = signal(false);

  protected readonly placedStatus = CustomerOrderStatus.Placed;
  private readonly liveStatus = computed(() => this.orderState()?.status ?? null);

  protected readonly statusCopy = computed(() =>
    ORDER_STATUS_COPY[this.orderState()?.status ?? CustomerOrderStatus.Placed],
  );

  /** `Rejected` / `Cancelled` show a card instead of the stepper (spec D14). */
  protected readonly stopped = computed(() => {
    const status = this.orderState()?.status;
    return status === CustomerOrderStatus.Rejected || status === CustomerOrderStatus.Cancelled;
  });

  protected readonly cancelledByCopy = computed(() => {
    const actor = this.orderState()?.cancelledBy ?? null;
    return actor === null ? null : CANCELLED_BY_COPY[actor];
  });

  protected readonly reasonCopy = computed(() => orderReasonCopy(this.orderState()?.reasonCode ?? null));

  constructor() {
    effect(() => {
      const raw = this.orderIdParam();
      const parsed = Number(raw);
      const id = Number.isInteger(parsed) && parsed > 0 ? parsed : null;
      untracked(() => {
        this.orderId.set(id);
        this.justPlaced.set(id !== null && this.placedOrderNotice.consume(id));
        void this.load(id, 'initial');
      });
    });
  }

  readonly placedAt = (): string => formatDateTime(this.orderState()?.placedAt ?? null);

  canRetry(): boolean {
    const error = this.errorState();
    return error === null || error.code !== AppErrorCode.OrderNotFound;
  }

  protected readonly errorTitle = (): string => {
    if (this.orderId() === null) return 'Order not found';
    return this.errorState()?.title ?? 'Something went wrong';
  };

  protected readonly errorDetail = (): string => {
    if (this.orderId() === null) {
      return 'The order link is invalid. Check the address and try again.';
    }
    if (this.errorState()?.code === AppErrorCode.OrderNotFound) {
      return 'We could not find this order for your account.';
    }
    return this.errorState()?.detail ?? 'Check your connection and try again.';
  };

  protected retry(): void {
    void this.load(this.orderId(), 'initial');
  }

  /** Opens the cancel dialog (spec D15); polling keeps running so the dialog sees the live status. */
  protected openCancel(): void {
    this.dialog.openModal<boolean, CancelOrderDialogData, CancelOrderDialogComponent>(CancelOrderDialogComponent, {
      ariaLabel: 'Cancel order',
      // The safe choice, "Keep order", has default focus (spec D15).
      autoFocus: 'marked',
      data: { status: this.liveStatus, submit: (request) => this.cancel(request) },
    });
  }

  private async cancel(request: CancelOrderRequest): Promise<CancelOrderOutcome> {
    const orderId = this.orderId();
    if (orderId === null) return 'failed';
    try {
      await firstValueFrom(this.ordersApi.cancelOrder({ orderId, cancelOrderBody: request }));
      await this.load(orderId, 'poll');
      return 'cancelled';
    } catch (error) {
      const code = isAppError(error) ? error.code : null;
      if (code === AppErrorCode.OrderNoLongerCancellable || code === AppErrorCode.ConcurrencyConflict) {
        // The backend refused because the order moved on (or raced with accept): the fresh status decides.
        await this.load(orderId, 'poll');
        return 'refetched';
      }
      return 'failed';
    }
  }

  private async load(orderId: number | null, mode: LoadMode): Promise<void> {
    if (orderId === null) {
      this.generation += 1;
      this.poller.halt();
      this.viewStateState.set('error');
      this.errorState.set(null);
      return;
    }

    const generation = ++this.generation;
    if (mode === 'initial') {
      this.viewStateState.set('loading');
      this.errorState.set(null);
      this.refreshFailedState.set(false);
      this.announcementState.set('');
    }

    try {
      const order = await firstValueFrom(this.ordersApi.getOrderDetails({ orderId }));
      if (generation !== this.generation) return;

      const previous = this.orderState();
      if (mode === 'poll' && previous !== null && previous.id === order.id && previous.status !== order.status) {
        this.announcementState.set(`Your order is now ${ORDER_STATUS_COPY[order.status].label}`);
      }
      this.orderState.set(order);
      this.refreshFailedState.set(false);
      this.viewStateState.set('loaded');
      this.poller.settled({ ok: true, keepPolling: !ORDER_STATUS_COPY[order.status].terminal });
    } catch (error) {
      if (generation !== this.generation) return;
      const appError = error as AppError;

      // A failed poll keeps the shown order and backs off; "not found" goes through the normal
      // AppErrorCode handling and stops polling (spec D13).
      if (mode === 'poll' && this.orderState() !== null && !isFinalError(appError)) {
        this.refreshFailedState.set(true);
        this.poller.settled({ ok: false, keepPolling: true });
        return;
      }

      this.poller.halt();
      this.errorState.set(appError);
      this.viewStateState.set('error');
      if (isFinalError(appError)) {
        this.orderState.set(null);
      }
    }
  }
}

function isFinalError(error: AppError): boolean {
  return error.code === AppErrorCode.OrderNotFound || error.code === AppErrorCode.ProfileNotCreated;
}
