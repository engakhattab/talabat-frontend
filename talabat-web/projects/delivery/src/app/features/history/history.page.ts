import { Component, computed, inject, signal } from '@angular/core';
import { DeliveriesApiService, DeliveryHistoryResponse } from '@talabat/api-delivery';
import {
  EmptyStateComponent,
  ErrorStateComponent,
  SpinnerComponent,
  StatusChipComponent,
} from '@talabat/shared-ui';
import { formatDateTime } from '@talabat/shared-util';
import { firstValueFrom } from 'rxjs';

import { isAccessDenied } from '../../core/errors/is-access-denied';
import { AccessUnavailableComponent } from '../../ui/access-unavailable.component';
import { addressLine } from '../../ui/address-line';
import { DELIVERY_STATUS_COPY } from '../../ui/delivery-status-copy';
import { FULFILLMENT_REASON_COPY } from '../../ui/fulfillment-reason-copy';

/** Where the read of the history stands. */
type HistoryLoadState = 'loading' | 'failed' | 'denied' | 'loaded';

/**
 * "Your deliveries" (design D19, user stories 51–56): every delivery the agent was assigned, from
 * `GET /api/agent/deliveries/history`, in the order the API returns it (newest first), active ones included. There
 * is no pagination and no client filter: the backend decides what belongs here. Status is written in words; a time
 * the API returns as null shows "—", never a guessed value; a reason is shown whenever the API returns one.
 */
@Component({
  selector: 'tal-history-page',
  imports: [AccessUnavailableComponent, EmptyStateComponent, ErrorStateComponent, SpinnerComponent, StatusChipComponent],
  template: `
    @if (accessDenied()) {
      <tal-access-unavailable />
    } @else {
      <h1 class="tal-ops-page-title">Your deliveries</h1>
      <section data-testid="history">
        @if (loadState() === 'loaded') {
          @if (deliveries().length === 0) {
            <tal-empty-state
              title="No deliveries yet"
              description="Deliveries you claim from the queue appear here."
            />
          } @else {
            <ul class="flex flex-col gap-3">
              @for (delivery of deliveries(); track delivery.id) {
                <li data-testid="history-record" [attr.data-delivery-id]="delivery.id">
                  <article class="tal-card p-4">
                    <p class="mb-2 font-semibold" data-testid="record-status">
                      <tal-status-chip [label]="statusCopy[delivery.status]" tone="neutral" />
                    </p>
                    <h2 class="text-sm font-semibold text-muted-ink">Deliver to</h2>
                    <p class="mt-1">
                      {{ address(delivery) }}
                    </p>
                    <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                      <dt class="text-muted-ink">Assigned</dt>
                      <dd class="m-0" data-testid="assigned-at">
                        @if (delivery.assignedAt; as at) {
                          <time [attr.datetime]="at">{{ localTime(at) }}</time>
                        } @else {
                          —
                        }
                      </dd>
                      <dt class="text-muted-ink">Handed over</dt>
                      <dd class="m-0" data-testid="delivered-at">
                        @if (delivery.deliveredAt; as at) {
                          <time [attr.datetime]="at">{{ localTime(at) }}</time>
                        } @else {
                          —
                        }
                      </dd>
                    </dl>
                    @if (delivery.reasonCode; as code) {
                      <p class="mt-2 font-semibold text-clay-ink" data-testid="record-reason">
                        Reason: {{ reasonCopy[code] }}
                      </p>
                    }
                  </article>
                </li>
              }
            </ul>
          }
        } @else if (loadState() === 'failed') {
          <tal-error-state
            title="We could not load your deliveries"
            description="Check your connection and try again."
            (retry)="load()"
          />
        } @else {
          <tal-spinner label="Loading your deliveries" />
        }
      </section>
    }
  `,
})
export class HistoryPage {
  private readonly deliveriesApi = inject(DeliveriesApiService);

  protected readonly loadState = signal<HistoryLoadState>('loading');
  /** The server refused this account (403): the access-unavailable view, with no retry (catalogue #32). */
  protected readonly accessDenied = computed(() => this.loadState() === 'denied');
  protected readonly deliveries = signal<readonly DeliveryHistoryResponse[]>([]);
  protected readonly statusCopy = DELIVERY_STATUS_COPY;
  protected readonly reasonCopy = FULFILLMENT_REASON_COPY;

  /** The API sends UTC instants; the agent reads them in the device's local time. */
  protected readonly localTime = (instant: string): string => formatDateTime(instant);
  protected readonly address = (delivery: DeliveryHistoryResponse): string =>
    addressLine(delivery.street, delivery.buildingNumber, delivery.floor, delivery.city);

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
