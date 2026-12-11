import { Component, computed, inject, resource, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { OrdersApiService, OrderListResponse, OrderSummaryDto } from '@talabat/api-customer';
import {
  ButtonComponent,
  EmptyStateComponent,
  ErrorStateComponent,
  SpinnerComponent,
  StatusChipComponent,
} from '@talabat/shared-ui';
import { CountPipe, formatDateTime, MoneyPipe } from '@talabat/shared-util';
import { firstValueFrom } from 'rxjs';

import { CUSTOMER_POLL_INTERVALS } from '../../../core/config/customer-poll-intervals';
import { OrderProgressDotsComponent } from '../components/order-progress-dots.component';
import { ORDER_STATUS_COPY } from '../copy/order-status-copy';
import { createPollScheduler } from '../polling/poll-scheduler';
import { AppError, AppErrorCode } from '../../../core/errors/app-error';

@Component({
  selector: 'tal-orders-page',
  imports: [
    ButtonComponent,
    CountPipe,
    EmptyStateComponent,
    ErrorStateComponent,
    MoneyPipe,
    OrderProgressDotsComponent,
    RouterLink,
    SpinnerComponent,
    StatusChipComponent,
  ],
  template: `
    <div class="mx-auto w-full max-w-2xl">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="font-display text-[1.75rem] leading-[2.125rem] font-bold text-ink">
          Your Orders
        </h1>
        @if (orders.hasValue()) {
          <tal-button
            ariaLabel="Refresh orders"
            [disabled]="orders.isLoading()"
            variant="secondary"
            (pressed)="refresh()"
          >
            Refresh
          </tal-button>
        }
      </div>

      @if (refreshFailed() && orders.hasValue()) {
        <p role="status" class="mt-4 rounded-tal-md border border-line bg-sand px-3 py-2 text-sm text-ink">
          Couldn't refresh your orders. We'll keep trying.
        </p>
      }

      @if (showSpinner()) {
        <div class="mt-6 grid min-h-56 place-items-center rounded-tal-md bg-white shadow-tal-sm">
          <tal-spinner label="Loading your orders" />
        </div>
      } @else if (ordersError()) {
        <div class="mt-6">
          <tal-error-state
            [description]="ordersErrorDescription()"
            [title]="ordersErrorTitle()"
            (retry)="retryOrders()"
          />
        </div>
      } @else if (orders.value(); as response) {
        @if (response.items.length === 0) {
          <div class="mt-6">
            <tal-empty-state
              actionLabel="Browse restaurants"
              description="You have not placed any orders yet. Browse restaurants to get started."
              title="No orders yet"
              (action)="browseRestaurants()"
            />
          </div>
        } @else {
          <ul class="mt-6 flex list-none flex-col gap-3 p-0" role="list">
            @for (order of response.items; track order.id) {
              <li>
                <a
                  routerLink="/orders/{{ order.id }}"
                  class="block rounded-tal-md border border-line bg-white p-4 shadow-tal-sm no-underline transition-shadow hover:shadow-tal-md"
                >
                  <div class="flex items-center justify-between gap-3">
                    <span class="font-display text-[1.125rem] leading-6 font-semibold text-ink">
                      Order <span class="font-mono">#{{ order.id }}</span>
                    </span>
                    <span class="text-sm leading-5 text-muted-ink">{{ formatDateTime(order.placedAt) }}</span>
                  </div>
                  <p class="mt-1 break-words text-sm font-medium text-ink">{{ order.restaurantName }}</p>
                  <div class="mt-2 flex flex-wrap items-center gap-3">
                    <tal-status-chip
                      [label]="statusCopy[order.status].label"
                      [tone]="statusCopy[order.status].tone"
                    />
                    <tal-order-progress-dots [status]="order.status" />
                    <span aria-hidden="true" class="tal-icon-directional ms-auto text-lg text-muted-ink">›</span>
                  </div>
                  <div class="mt-2 flex items-center justify-between gap-3">
                    <span class="text-sm leading-5 text-muted-ink">{{ order.itemCount | talCount: 'item' }}</span>
                    <span class="text-base font-semibold text-ink">{{ order.total | talMoney }}</span>
                  </div>
                </a>
              </li>
            }
          </ul>

          <nav aria-label="Order history pagination" class="mt-6 flex items-center justify-between">
            <tal-button
              ariaLabel="Previous page"
              [disabled]="currentPage() === 1"
              size="lg"
              variant="secondary"
              (pressed)="previousPage()"
            >
              Previous
            </tal-button>
            <span class="text-sm leading-5 text-muted-ink">
              Page {{ currentPage() }} of {{ totalPages() }}
            </span>
            <tal-button
              ariaLabel="Next page"
              [disabled]="currentPage() >= totalPages()"
              size="lg"
              variant="secondary"
              (pressed)="nextPage()"
            >
              Next
            </tal-button>
          </nav>
        }
      } @else {
        <div class="mt-6">
          <tal-empty-state
            actionLabel="Browse restaurants"
            description="You have not placed any orders yet. Browse restaurants to get started."
            title="No orders yet"
            (action)="browseRestaurants()"
          />
        </div>
      }
    </div>
  `,
})
export class OrdersPage {
  private readonly api = inject(OrdersApiService);
  private readonly router = inject(Router);

  readonly pageSize = 10;
  readonly currentPage = signal(1);
  protected readonly formatDateTime = formatDateTime;

  private readonly pollIntervals = inject(CUSTOMER_POLL_INTERVALS);
  protected readonly statusCopy = ORDER_STATUS_COPY;

  private readonly refreshFailedState = signal(false);
  /** True while the shown page is stale because the last poll or refresh failed (spec D13). */
  readonly refreshFailed = this.refreshFailedState.asReadonly();
  /** Last page that loaded successfully; a failed poll keeps showing it. */
  private lastLoaded: OrderListResponse | null = null;

  private readonly poller = createPollScheduler({
    intervalMs: this.pollIntervals.orderListPollMs,
    poll: () => this.orders.reload(),
  });

  readonly orders = resource({
    params: () => this.currentPage(),
    loader: ({ params: page }) => this.loadOrders(page),
  });

  /** Spinner only for a first load or a page change; a poll or refresh keeps the shown list. */
  protected readonly showSpinner = computed(
    () => this.orders.status() === 'loading' || (this.orders.isLoading() && !this.orders.hasValue()),
  );

  readonly totalPages = computed(() => {
    const response = this.orders.value();
    if (!response) return 1;
    return Math.ceil(response.totalCount / this.pageSize);
  });

  readonly ordersError = computed<AppError | undefined>(() => {
    const error = this.orders.error();
    if (!error) return undefined;

    return isAppError(error)
      ? error
      : {
          status: 0,
          code: AppErrorCode.Unknown,
          title: 'Something went wrong',
          isNetworkError: false,
        };
  });

  protected readonly ordersErrorTitle = computed(() =>
    this.ordersError()?.isNetworkError
      ? 'Cannot reach the server'
      : 'Your orders could not be loaded',
  );

  protected readonly ordersErrorDescription = computed(() =>
    this.ordersError()?.isNetworkError
      ? 'Check your connection and try again.'
      : 'Please try again in a moment.',
  );

  protected retryOrders(): void {
    this.orders.reload();
  }

  protected refresh(): void {
    this.orders.reload();
  }

  protected previousPage(): void {
    this.currentPage.set(Math.max(1, this.currentPage() - 1));
  }

  protected nextPage(): void {
    this.currentPage.set(this.currentPage() + 1);
  }

  protected browseRestaurants(): void {
    void this.router.navigateByUrl('/restaurants');
  }

  private async loadOrders(page: number): Promise<OrderListResponse> {
    try {
      const response = await firstValueFrom(this.api.getOrders({ page, pageSize: this.pageSize }));
      if (page > 1 && response.items.length === 0) {
        this.currentPage.set(1);
      }
      this.lastLoaded = response;
      this.refreshFailedState.set(false);
      // One request for the current page, and only while it shows a non-terminal order (spec D13).
      this.poller.settled({ ok: true, keepPolling: hasActiveOrder(response) });
      return response;
    } catch (error: unknown) {
      const shown = this.lastLoaded;
      if (shown !== null && shown.page === page) {
        // A failed poll or refresh keeps the shown orders and backs off (spec D13).
        this.refreshFailedState.set(true);
        this.poller.settled({ ok: false, keepPolling: hasActiveOrder(shown) });
        return shown;
      }
      this.poller.halt();
      throw toResourceError(error);
    }
  }
}

function hasActiveOrder(response: OrderListResponse): boolean {
  return response.items.some((order) => !ORDER_STATUS_COPY[order.status].terminal);
}

function toResourceError(error: unknown): Error {
  if (!isAppError(error)) return new Error('Something went wrong');

  return Object.assign(new Error(error.title), error);
}

function isAppError(error: unknown): error is AppError {
  if (typeof error !== 'object' || error === null) return false;

  const candidate = error as Partial<AppError>;
  return (
    typeof candidate.status === 'number' &&
    typeof candidate.code === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.isNetworkError === 'boolean'
  );
}
