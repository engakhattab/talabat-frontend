import { Component, DestroyRef, computed, effect, inject, resource, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { OrdersApiService, OrderListResponse } from '@talabat/api-customer';
import { ButtonComponent, EmptyStateComponent, ErrorStateComponent, OrderRingComponent } from '@talabat/shared-ui';
import { formatStageTime } from '@talabat/shared-util';
import { firstValueFrom } from 'rxjs';

import { CUSTOMER_POLL_INTERVALS } from '../../../core/config/customer-poll-intervals';
import { AppError, AppErrorCode, isAppError } from '../../../core/errors/app-error';
import { adviceFor } from '../../../core/errors/error-advice';
import { ActiveOrdersStore } from '../../../core/orders/active-orders.store';
import { orderStage } from '../../../core/orders/order-stage';
import { UnansweredOrderStore } from '../../../core/placed-order/unanswered-order.store';
import { createPollScheduler } from '../../../core/polling/poll-scheduler';
import { ActiveOrderCardComponent } from '../components/active-order-card.component';
import { EarlierOrderRowComponent } from '../components/earlier-order-row.component';

/** The customer's orders (board 63): what is on its way first, then the rest, a page at a time. */
@Component({
  selector: 'tal-orders-page',
  imports: [
    ActiveOrderCardComponent,
    ButtonComponent,
    EarlierOrderRowComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    OrderRingComponent,
  ],
  template: `
    <div class="mx-auto w-full max-w-2xl">
      <div class="flex min-h-11 flex-wrap items-center justify-between gap-x-3">
        <h1 class="tal-display m-0 text-[2.125rem]">Your orders</h1>
        @if (orders.hasValue()) {
          <tal-button ariaLabel="Refresh orders" [disabled]="orders.isLoading()" variant="ghost" (pressed)="refresh()">
            Refresh
          </tal-button>
        }
      </div>

      <div class="empty:hidden" role="status">
        @if (orders.hasValue() && staleSince(); as time) {
          <div class="mt-3 flex items-center gap-3 rounded-tal-md bg-saffron-tint px-4 py-3">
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
              <p class="m-0 text-[0.8125rem]">{{ active().length > 0 ? 'Trying again by itself.' : 'Press Refresh to try again.' }}</p>
            </div>
          </div>
        }
      </div>

      @if (showShapes()) {
        <p class="tal-visually-hidden" role="status">Loading your orders</p>
        <div class="mt-4 grid gap-3" aria-hidden="true">
          @for (shape of [1, 2, 3, 4]; track shape) {
            <div class="flex items-center gap-3.5 rounded-tal-lg bg-soft px-4 py-3">
              <span class="size-10 flex-none rounded-full bg-line"></span>
              <span class="grid min-h-13 flex-1 content-center gap-2">
                <span class="h-4 w-2/5 rounded-tal-xs bg-line"></span>
                <span class="h-3 w-3/5 rounded-tal-xs bg-line"></span>
              </span>
            </div>
          }
        </div>
      } @else if (ordersError(); as error) {
        <div class="mt-6">
          <tal-error-state title="We couldn’t load your orders" [description]="adviceFor(error)" (retry)="refresh()" />
        </div>
      } @else if (orders.value()?.items?.length) {
        <div [class.grayscale]="staleSince() !== null">
          @if (active().length > 0) {
            <ul class="m-0 mt-4 grid list-none gap-3 p-0" role="list" aria-label="On their way">
              @for (order of active(); track order.id) {
                <li><tal-active-order-card [order]="order" /></li>
              }
            </ul>
          }
          @if (earlier().length > 0) {
            <h2 class="m-0 mt-6 mb-2.5 text-[0.9375rem] font-semibold">Earlier</h2>
            <ul class="m-0 grid list-none gap-3 p-0" role="list">
              @for (order of earlier(); track order.id) {
                <li><tal-earlier-order-row [order]="order" /></li>
              }
            </ul>
          }
        </div>

        @if (totalPages() > 1) {
          <nav aria-label="Order history pagination" class="mt-6 flex items-center justify-between gap-3">
            <tal-button ariaLabel="Previous page" [disabled]="currentPage() === 1" variant="secondary" (pressed)="previousPage()">
              Previous
            </tal-button>
            <span class="text-sm text-muted-ink">Page {{ currentPage() }} of {{ totalPages() }}</span>
            <tal-button
              ariaLabel="Next page"
              [disabled]="currentPage() >= totalPages()"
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
            actionLabel="See who’s open"
            description="Your first one will show up here."
            title="No orders yet"
            (action)="openMarket()"
          >
            <tal-order-ring state-drawing [filled]="0" [size]="72" />
          </tal-empty-state>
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
  protected readonly adviceFor = adviceFor;

  private readonly activeOrders = inject(ActiveOrdersStore);
  private readonly unanswered = inject(UnansweredOrderStore);
  private readonly pollIntervals = inject(CUSTOMER_POLL_INTERVALS);

  /** Since when the shown page is old, because the last poll or refresh failed (specs/008, D34). */
  protected readonly staleSince = signal<string | null>(null);
  private lastAnswer: Date | null = null;
  /** Last page that loaded successfully; a failed poll keeps showing it. */
  private lastLoaded: OrderListResponse | null = null;

  private readonly poller = createPollScheduler({
    intervalMs: this.pollIntervals.orderListPollMs,
    poll: () => this.orders.reload(),
  });

  private isGone = false;

  constructor() {
    // An order without an answer turned out to have arrived: the list on the screen may be older than it.
    let waitingFor: number | null = null;
    effect(() => {
      const customer = this.unanswered.exists() ? this.activeOrders.customerId() : null;
      const isSettled = customer === null && waitingFor !== null && waitingFor === this.activeOrders.customerId();
      waitingFor = customer;
      if (isSettled) untracked(() => this.orders.reload());
    });
    // A late answer is for nobody: the strip has asked for itself by then.
    inject(DestroyRef).onDestroy(() => (this.isGone = true));
  }

  readonly orders = resource({
    params: () => this.currentPage(),
    loader: ({ params: page }) => this.loadOrders(page),
  });

  protected readonly active = computed(() => this.shown().filter((order) => !orderStage(order).isOver));
  protected readonly earlier = computed(() => this.shown().filter((order) => orderStage(order).isOver));
  private readonly shown = computed(() => (this.orders.hasValue() ? this.orders.value().items : []));

  /** Only for a first load or a page change; a poll or refresh keeps the shown list. */
  protected readonly showShapes = computed(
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

  protected refresh(): void {
    this.orders.reload();
  }

  protected previousPage(): void {
    this.currentPage.set(Math.max(1, this.currentPage() - 1));
  }

  protected nextPage(): void {
    this.currentPage.set(this.currentPage() + 1);
  }

  protected openMarket(): void {
    void this.router.navigateByUrl('/restaurants');
  }

  private async loadOrders(page: number): Promise<OrderListResponse> {
    const customer = this.activeOrders.customerId();
    try {
      const response = await firstValueFrom(this.api.getOrders({ page, pageSize: this.pageSize }));
      if (page > 1 && response.items.length === 0) {
        this.currentPage.set(1);
      }
      this.lastLoaded = response;
      this.lastAnswer = new Date();
      this.staleSince.set(null);
      if (page === 1 && !this.isGone) this.activeOrders.heardAll(customer, response.items);
      // One request for the current page, and only while it shows a non-terminal order (spec D13).
      this.poller.settled({ ok: true, keepPolling: hasActiveOrder(response) });
      return response;
    } catch (error: unknown) {
      const shown = this.lastLoaded;
      if (shown !== null && shown.page === page) {
        // A failed poll or refresh keeps the shown orders and backs off (spec D13).
        this.staleSince.set(formatStageTime(this.lastAnswer?.toISOString()));
        this.poller.settled({ ok: false, keepPolling: hasActiveOrder(shown) });
        return shown;
      }
      this.poller.halt();
      throw toResourceError(error);
    }
  }
}

function hasActiveOrder(response: OrderListResponse): boolean {
  return response.items.some((order) => !orderStage(order).isOver);
}

function toResourceError(error: unknown): Error {
  if (!isAppError(error)) return new Error('Something went wrong');

  return Object.assign(new Error(error.title), error);
}
