import { Component, inject, signal } from '@angular/core';

import { AvailabilityCommandOutcome, AvailabilityStore } from '../../core/availability/availability.store';
import { DeliveryErrorCode } from '../../core/errors/delivery-error';
import { AvailabilityControlComponent } from './availability-control.component';

/**
 * The queue screen (design D9, D14): the agent's Availability control above the deliveries waiting for an agent.
 * Messages after a refused command go to one polite live region, which is always in the DOM so screen readers
 * announce changes to it.
 */
@Component({
  selector: 'tal-queue-page',
  imports: [AvailabilityControlComponent],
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
  `,
})
export class QueuePage {
  protected readonly availability = inject(AvailabilityStore);
  protected readonly notice = signal('');

  constructor() {
    void this.availability.refresh();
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
