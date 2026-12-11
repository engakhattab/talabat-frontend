import { Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { DeliveriesApiService, PendingDeliveryResponse } from '@talabat/api-delivery';
import { ButtonComponent, EmptyStateComponent, ErrorStateComponent, SpinnerComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { AvailabilityCommandOutcome } from '../../core/availability/availability-command-outcome';
import { AvailabilityStore } from '../../core/availability/availability.store';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { QueueNoticeStore } from '../../core/notices/queue-notice.store';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';
import { isDeliveryError } from '../../core/errors/is-delivery-error';
import { isAccessDenied } from '../../core/errors/is-access-denied';
import { createPollScheduler } from '../../core/polling/poll-scheduler';
import { AccessUnavailableComponent } from '../../ui/access-unavailable.component';
import { AvailabilityControlComponent } from './availability-control.component';
import { QueueCardComponent } from './queue-card.component';

type QueueLoadState = 'loading' | 'failed' | 'loaded';

/**
 * The queue screen (design D7, D9, D14): the agent's Availability control above the deliveries waiting for an
 * agent. The queue is always readable, whatever the Availability; the cards keep the API's order (the backend
 * decides it). The list is re-read every `queuePollMs` (D15) while the screen is open and the tab visible; a
 * failed re-read keeps the shown cards and says so. The Availability is not polled (D14).
 *
 * Claim (D9, D22) is enabled only when the server Availability is `Available` ("Go online to claim" otherwise; no
 * Claim at all while Suspended) and is single-flight. A refusal branches on the typed code only: a lost race re-reads
 * the queue, "not available" re-reads the Availability, anything else shows a generic message and re-reads both.
 * Messages after a refused command go to one polite live region, which is always in the DOM so screen
 * readers announce changes to it.
 */
@Component({
  selector: 'tal-queue-page',
  imports: [
    AccessUnavailableComponent,
    AvailabilityControlComponent,
    ButtonComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    QueueCardComponent,
    SpinnerComponent,
  ],
  template: `
    @if (accessDenied()) {
      <tal-access-unavailable />
    } @else {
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
            @if (refreshFailed()) {
              <p class="mb-2 text-clay-ink">We couldn't refresh the queue. This is the last list we read.</p>
            }
            <ul class="flex flex-col gap-3">
              @for (delivery of list; track delivery.id) {
                <li [attr.data-delivery-id]="delivery.id">
                  <tal-queue-card [delivery]="delivery" [now]="readAt()">
                    @if (availability.status() !== 'Suspended') {
                      <tal-button
                        class="mt-3 w-full"
                        [disabled]="!canClaim() || (claimingId() !== null && claimingId() !== delivery.id)"
                        [busy]="claimingId() === delivery.id"
                        (pressed)="claim(delivery.id)"
                      >
                        {{ canClaim() ? 'Claim' : 'Go online to claim' }}
                      </tal-button>
                    }
                  </tal-queue-card>
                </li>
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
    }
  `,
})
export class QueuePage {
  protected readonly availability = inject(AvailabilityStore);
  private readonly deliveriesApi = inject(DeliveriesApiService);
  private readonly router = inject(Router);
  private readonly poller = createPollScheduler({
    intervalMs: inject(DELIVERY_POLL_INTERVALS).queuePollMs,
    poll: () => void this.loadQueue(),
  });
  private loading = false;

  /** Starts with the message the active delivery screen left (Delivered, Released, Failure reported), if any. */
  protected readonly notice = signal(inject(QueueNoticeStore).take());
  protected readonly deliveries = signal<readonly PendingDeliveryResponse[] | null>(null);
  protected readonly queueState = signal<QueueLoadState>('loading');
  /** The delivery whose claim is in flight; while set, no other claim can start. */
  protected readonly claimingId = signal<number | null>(null);
  /** The queue read refused this account (403). */
  private readonly queueDenied = signal(false);
  /** Either read was refused with 403: the access-unavailable view, with no retry (catalogue #32). */
  protected readonly accessDenied = computed(() => this.queueDenied() || this.availability.accessDenied());
  protected readonly canClaim = computed(() => this.availability.status() === 'Available');
  /** A re-read failed while an older list is shown. */
  protected readonly refreshFailed = signal(false);
  /** When the shown queue was read; the cards measure the waiting time against it. */
  protected readonly readAt = signal(Date.now());

  constructor() {
    void this.availability.refresh();
    void this.loadQueue();
  }

  /** Reads the pending list; one read at a time (a poll that fires during a read is dropped). */
  protected async loadQueue(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    this.queueState.set('loading');
    let ok = true;
    try {
      const list = await firstValueFrom(this.deliveriesApi.getPendingDeliveries());
      this.readAt.set(Date.now());
      this.deliveries.set(list);
      this.queueState.set('loaded');
    } catch (error) {
      ok = false;
      this.queueState.set('failed');
      if (isAccessDenied(error)) {
        // Asking again gets the same answer, so polling stops with the view.
        this.queueDenied.set(true);
        this.loading = false;
        this.poller.settled(false, false);
        return;
      }
    }
    this.refreshFailed.set(!ok && this.deliveries() !== null);
    this.loading = false;
    this.poller.settled(ok);
  }

  /** Single-flight claim: a second tap (or another card) while one claim runs is ignored. */
  protected async claim(deliveryId: number): Promise<void> {
    if (this.claimingId() !== null || !this.canClaim()) return;
    this.claimingId.set(deliveryId);
    this.notice.set('');
    try {
      await firstValueFrom(this.deliveriesApi.assignDelivery({ deliveryId }));
      await this.availability.refresh();
      await this.router.navigateByUrl('/active');
    } catch (error) {
      const code = isDeliveryError(error) ? error.code : DeliveryErrorCode.Unknown;
      this.notice.set(claimNotice(code));
      await Promise.all([
        code === DeliveryErrorCode.AgentNotAvailableException ? Promise.resolve() : this.loadQueue(),
        code === DeliveryErrorCode.DeliveryAlreadyAssignedException ? Promise.resolve() : this.availability.refresh(),
      ]);
    } finally {
      this.claimingId.set(null);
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

/** The message after a refused claim (D22): the wire codes as they are, never the status or the message text. */
function claimNotice(code: DeliveryErrorCode): string {
  switch (code) {
    case DeliveryErrorCode.DeliveryAlreadyAssignedException:
      return 'Another agent took this delivery. The queue is up to date.';
    case DeliveryErrorCode.AgentNotAvailableException:
      return 'You are not available to claim right now. This is your current Availability.';
    default:
      return 'We could not claim this delivery. The queue and your Availability are up to date.';
  }
}
