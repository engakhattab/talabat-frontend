import { Component, inject, signal } from '@angular/core';
import { DeliveriesApiService, PendingDeliveryResponse } from '@talabat/api-delivery';
import { EmptyStateComponent, ErrorStateComponent, SpinnerComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { AvailabilityCommandOutcome, AvailabilityStore } from '../../core/availability/availability.store';
import { DeliveryErrorCode } from '../../core/errors/delivery-error';
import { AvailabilityControlComponent } from './availability-control.component';
import { QueueCardComponent } from './queue-card.component';

type QueueLoadState = 'loading' | 'failed' | 'loaded';

/**
 * The queue screen (design D7, D9, D14): the agent's Availability control above the deliveries waiting for an
 * agent. The queue is always readable, whatever the Availability; the cards keep the API's order (the backend
 * decides it). Messages after a refused command go to one polite live region, which is always in the DOM so screen
 * readers announce changes to it.
 */
@Component({
  selector: 'tal-queue-page',
  imports: [AvailabilityControlComponent, EmptyStateComponent, ErrorStateComponent, QueueCardComponent, SpinnerComponent],
  template: `
    <h1 class="tal-ops-page-title">Queue</h1>
    <p class="mb-2 font-semibold text-clay-ink" data-testid="queue-notice" role="status" aria-live="polite">
      {{ notice() }}
    </p>
    <tal-availability-control
      [status]="availability.status()"
      [state]="availability.state()"
      [pending]="availability.commandPending()"
      (goOnline)="changeAvailability('online')"
      (goOffline)="changeAvailability('offline')"
      (retry)="availability.refresh()"
    />
    <section data-testid="queue" aria-labelledby="queue-heading">
      <h2 id="queue-heading" class="mb-2 text-lg font-semibold">Waiting for an agent</h2>
      @if (deliveries(); as list) {
        @if (list.length === 0) {
          <tal-empty-state
            title="No deliveries are waiting"
            description="New deliveries appear here when restaurants accept orders."
          />
        } @else {
          <ul class="flex flex-col gap-3">
            @for (delivery of list; track delivery.id) {
              <li><tal-queue-card [delivery]="delivery" [now]="readAt()" /></li>
            }
          </ul>
        }
      } @else if (queueState() === 'failed') {
        <tal-error-state
          title="We could not load the queue"
          description="Check your connection and try again."
          (retry)="loadQueue()"
        />
      } @else {
        <tal-spinner label="Loading the queue" />
      }
    </section>
  `,
})
export class QueuePage {
  protected readonly availability = inject(AvailabilityStore);
  private readonly deliveriesApi = inject(DeliveriesApiService);

  protected readonly notice = signal('');
  protected readonly deliveries = signal<readonly PendingDeliveryResponse[] | null>(null);
  protected readonly queueState = signal<QueueLoadState>('loading');
  /** When the shown queue was read; the cards measure the waiting time against it. */
  protected readonly readAt = signal(Date.now());

  constructor() {
    void this.availability.refresh();
    void this.loadQueue();
  }

  protected async loadQueue(): Promise<void> {
    this.queueState.set('loading');
    try {
      const list = await firstValueFrom(this.deliveriesApi.getPendingDeliveries());
      this.readAt.set(Date.now());
      this.deliveries.set(list);
      this.queueState.set('loaded');
    } catch {
      this.queueState.set('failed');
    }
  }

  protected async changeAvailability(target: 'online' | 'offline'): Promise<void> {
    this.notice.set('');
    const outcome =
      target === 'online' ? await this.availability.goOnline() : await this.availability.goOffline();
    this.notice.set(availabilityNotice(outcome));
  }
}

/** The message after an Availability command; the store has already re-read the Availability shown below it. */
function availabilityNotice(outcome: AvailabilityCommandOutcome): string {
  switch (outcome) {
    case null:
      return '';
    case DeliveryErrorCode.InvalidDeliveryAgentStatusTransitionException:
    case DeliveryErrorCode.AgentNotAvailableException:
    case DeliveryErrorCode.ConcurrencyConflict:
      return 'We could not change your Availability: it had already changed. This is your current Availability.';
    default:
      return 'We could not change your Availability. This is your current Availability.';
  }
}
