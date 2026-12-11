import { Component, inject, signal } from '@angular/core';
import { DeliveriesApiService, DeliveryHistoryResponse } from '@talabat/api-delivery';
import { EmptyStateComponent, ErrorStateComponent, SpinnerComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

/** Where the read of the history stands. */
type HistoryLoadState = 'loading' | 'failed' | 'loaded';

/**
 * "Your deliveries" (design D19, user stories 51–56): every delivery the agent was assigned, from
 * `GET /api/agent/deliveries/history`, in the order the API returns it (newest first), active ones included. There
 * is no pagination and no client filter: the backend decides what belongs here.
 */
@Component({
  selector: 'tal-history-page',
  imports: [EmptyStateComponent, ErrorStateComponent, SpinnerComponent],
  template: `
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
              <li data-testid="history-record" [attr.data-delivery-id]="delivery.id"></li>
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
  `,
})
export class HistoryPage {
  private readonly deliveriesApi = inject(DeliveriesApiService);

  protected readonly loadState = signal<HistoryLoadState>('loading');
  protected readonly deliveries = signal<readonly DeliveryHistoryResponse[]>([]);

  constructor() {
    void this.load();
  }

  /** Reads the history; any failure shows the retryable error (401 is handled by the auth interceptor). */
  protected async load(): Promise<void> {
    this.loadState.set('loading');
    try {
      this.deliveries.set(await firstValueFrom(this.deliveriesApi.getDeliveryHistory()));
      this.loadState.set('loaded');
    } catch {
      this.loadState.set('failed');
    }
  }
}
