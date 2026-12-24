import { Component, computed, inject, signal } from '@angular/core';
import { DeliveriesApiService, DeliveryHistoryResponse } from '@talabat/api-delivery';
import { ErrorStateComponent, OrderRingComponent, SpinnerComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { isAccessDenied } from '../../core/errors/is-access-denied';
import { AccessUnavailableComponent } from '../../ui/access-unavailable.component';
import { StatePanelComponent } from '../../ui/state-panel.component';
import { timeOfDay } from '../../ui/time-of-day';
import { deliveryEnding } from './delivery-ending';
import { historyDays } from './history-days';

/** Where the read of the history stands. */
type HistoryLoadState = 'loading' | 'failed' | 'denied' | 'loaded';

/**
 * History (board 67; specs/007 D19): every delivery the agent holds or finished, from
 * `GET /api/agent/deliveries/history`, in the order the API returns it, under the day it was taken. There is no
 * pagination and no client filter: the backend decides what belongs here. An order that was given back isn't in it
 * (specs/008 D28), so no sentence here promises one.
 */
@Component({
  selector: 'tal-history-page',
  imports: [AccessUnavailableComponent, ErrorStateComponent, OrderRingComponent, SpinnerComponent, StatePanelComponent],
  template: `
    <div class="tal-ops-body tal-ops-body--first">
      @if (accessDenied()) {
        <tal-access-unavailable />
      } @else {
        <h1 class="tal-ops-page-title">History</h1>
        <section class="flex flex-1 flex-col" data-testid="history">
          @if (loadState() === 'loaded') {
            @for (day of days(); track $index) {
              <h2 class="mb-1 mt-4 font-semibold text-muted-ink">{{ day.title }}</h2>
              <ul class="m-0 list-none p-0">
                @for (row of day.rows; track row.delivery.id) {
                  <li
                    class="flex items-center gap-3 border-b border-line py-3"
                    data-testid="history-record"
                    [attr.data-delivery-id]="row.delivery.id"
                  >
                    <tal-order-ring class="shrink-0" [filled]="row.ending.filled" [state]="row.ending.state" [size]="44" />
                    <div class="min-w-0 flex-1">
                      <h3 class="m-0 break-words text-base font-semibold">
                        <bdi>{{ row.delivery.buildingNumber }}, {{ row.delivery.street }}</bdi>
                      </h3>
                      <p class="m-0 text-muted-ink" data-testid="record-status">
                        {{ row.ending.words }}@if (row.ending.at; as at) {&ngsp;at <time [attr.datetime]="at">{{ timeOf(at) }}</time>}
                      </p>
                    </div>
                    <span class="font-semibold"><span class="sr-only">Order </span>#{{ row.delivery.orderId }}</span>
                  </li>
                }
              </ul>
            } @empty {
              <tal-state-panel icon="list" heading="Nothing here yet" detail="Your deliveries show up here, with how they ended." />
            }
          } @else if (loadState() === 'failed') {
            <tal-error-state
              title="We couldn’t load your deliveries"
              description="Check your connection and try again."
              (retry)="load()"
            />
          } @else {
            <tal-spinner label="Loading your deliveries" />
          }
        </section>
      }
    </div>
  `,
})
export class HistoryPage {
  private readonly deliveriesApi = inject(DeliveriesApiService);

  protected readonly loadState = signal<HistoryLoadState>('loading');
  /** The server refused this account (403): the access-unavailable view, with no retry (specs/007, test 32). */
  protected readonly accessDenied = computed(() => this.loadState() === 'denied');
  private readonly deliveries = signal<readonly DeliveryHistoryResponse[]>([]);
  protected readonly days = computed(() =>
    historyDays(this.deliveries(), new Date()).map((day) => ({
      title: day.title,
      rows: day.deliveries.map((delivery) => ({ delivery, ending: deliveryEnding(delivery) })),
    })),
  );
  protected readonly timeOf = timeOfDay;

  constructor() {
    void this.load();
  }

  /**
   * Reads the history. A 403 shows the access-unavailable view; any other failure shows the retryable error (401 is
   * handled by the auth interceptor).
   */
  protected async load(): Promise<void> {
    this.loadState.set('loading');
    try {
      this.deliveries.set(await firstValueFrom(this.deliveriesApi.getDeliveryHistory()));
      this.loadState.set('loaded');
    } catch (error) {
      this.loadState.set(isAccessDenied(error) ? 'denied' : 'failed');
    }
  }
}
