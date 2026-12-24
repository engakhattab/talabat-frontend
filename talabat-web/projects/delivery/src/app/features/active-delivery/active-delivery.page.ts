import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  ActiveDeliveryResponse,
  DeliveriesApiService,
  DeliveryIdResponse,
  FailDeliveryBody,
} from '@talabat/api-delivery';
import {
  ButtonComponent,
  DialogService,
  ErrorStateComponent,
  SpinnerComponent,
  StatusChipComponent,
} from '@talabat/shared-ui';
import { Observable, firstValueFrom } from 'rxjs';

import { AvailabilityStore } from '../../core/availability/availability.store';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';
import { isDeliveryError } from '../../core/errors/is-delivery-error';
import { isAccessDenied } from '../../core/errors/is-access-denied';
import { QueueNoticeStore } from '../../core/notices/queue-notice.store';
import { createPollScheduler } from '../../core/polling/poll-scheduler';
import { FailureReportDialogComponent } from '../../ui/failure-report-dialog.component';
import { FailureReportDialogData } from '../../ui/failure-report-dialog-data';
import { FailureReportOutcome } from '../../ui/failure-report-outcome';
import { AccessUnavailableComponent } from '../../ui/access-unavailable.component';
import { addressLine } from '../../ui/address-line';
import { DELIVERY_STATUS_COPY } from '../../ui/delivery-status-copy';
import { KITCHEN_STATUS_COPY } from '../../ui/kitchen-status-copy';
import { ReleaseDialogComponent } from './release-dialog.component';

/** Where the last read of the active delivery stands; `none` is the 404 "no active delivery" answer. */
type ActiveLoadState = 'loading' | 'failed' | 'denied' | 'none' | 'loaded';

type LifecycleAction = 'arrive' | 'pickUp' | 'outForDelivery' | 'deliver';
type SecondaryAction = 'release' | 'fail';

interface LifecycleStep {
  readonly action: LifecycleAction;
  readonly label: string;
  /** False only for "Picked up" while the kitchen has not marked the order ready (D16). */
  readonly enabled: boolean;
}

/**
 * The active delivery screen (design D7, D15, D16, D17 and the action matrix). Every value on it comes from
 * `GET /api/agent/deliveries/active`; a 404 `DeliveryNotFound` is the "no active delivery" answer, not an error.
 *
 * One large primary action per step, derived from `status` and `fulfillmentStatus` only; the backend decides every
 * transition. Every command is single-flight, is never retried, and is followed by a re-read of the delivery.
 * Messages after a command go to one polite live region, always in the DOM so screen readers announce it.
 */
@Component({
  selector: 'tal-active-delivery-page',
  imports: [AccessUnavailableComponent, ButtonComponent, ErrorStateComponent, RouterLink, SpinnerComponent, StatusChipComponent],
  template: `
    @if (accessDenied()) {
      <tal-access-unavailable />
    } @else {
      <h1 class="tal-ops-page-title">Active delivery</h1>
      <p class="mb-2 font-semibold text-hibiscus" data-testid="active-notice" role="status" aria-live="polite">
        {{ notice() }}
      </p>
      <section data-testid="active-delivery">
        @if (delivery(); as current) {
          <h2 #stepHeading class="mb-2 text-lg font-semibold" data-testid="step-heading" tabindex="-1">
            <tal-status-chip [label]="statusText()" tone="neutral" />
          </h2>
          @if (refreshFailed()) {
            <p class="mb-2 text-hibiscus">We couldn't refresh this delivery. This is the last state we read.</p>
          }
          @if (step(); as next) {
            <div class="mb-4" data-testid="primary-action">
              <tal-button
                class="w-full"
                size="lg"
                [disabled]="!next.enabled || pending() !== null"
                [busy]="pending() === next.action"
                (pressed)="advance(next.action)"
              >
                {{ next.label }}
              </tal-button>
              @if (!next.enabled) {
                <p class="mt-2 font-semibold text-hibiscus" data-testid="kitchen-status">
                  Not ready yet: {{ kitchenStatus() }}. "Picked up" turns on when the kitchen marks the order ready.
                </p>
              }
            </div>
          } @else {
            <div class="mb-4" data-testid="read-only">
              <p class="mb-2 text-muted-ink">There is nothing to do on this delivery from here.</p>
              <tal-button variant="secondary" (pressed)="load()">Reload</tal-button>
            </div>
          }
          <article class="tal-card mb-3 p-4" aria-labelledby="pickup-heading">
            <h3 id="pickup-heading" class="text-sm font-semibold text-muted-ink">Pick up from</h3>
            <p class="font-display text-xl font-medium">{{ current.restaurantName }}</p>
            <p class="mt-1">{{ pickupAddress() }}</p>
          </article>
          <article class="tal-card mb-3 p-4" aria-labelledby="dropoff-heading">
            <h3 id="dropoff-heading" class="text-sm font-semibold text-muted-ink">Deliver to</h3>
            <p class="mt-1">{{ dropOffAddress() }}</p>
            @if (current.customerPhoneNumber) {
              <a
                class="mt-2 inline-flex min-h-(--tal-touch-target) items-center font-semibold text-action underline"
                [attr.href]="'tel:' + current.customerPhoneNumber"
              >
                Call the customer: {{ current.customerPhoneNumber }}
              </a>
            } @else {
              <p class="mt-2 text-muted-ink">No phone number for this customer.</p>
            }
          </article>
          @if (secondary(); as other) {
            <section class="mt-6 border-t border-line pt-4" data-testid="secondary-action" aria-labelledby="problem-heading">
              <h3 id="problem-heading" class="mb-2 text-sm font-semibold text-muted-ink">
                {{ other === 'release' ? 'Cannot pick this up?' : 'Cannot hand this over?' }}
              </h3>
              <tal-button
                class="w-full"
                variant="secondary"
                [disabled]="pending() !== null"
                [busy]="pending() === other"
                (pressed)="other === 'release' ? confirmRelease() : reportFailure()"
              >
                {{ other === 'release' ? 'Release this delivery' : 'Report a failure' }}
              </tal-button>
            </section>
          }
        } @else if (loadState() === 'none') {
          <div class="tal-state tal-state--empty">
            <h2>No active delivery</h2>
            <p>Claim a delivery from the queue to start one.</p>
            <a
              class="tal-button tal-button--primary mt-3 inline-flex min-h-(--tal-touch-target) items-center"
              routerLink="/queue"
            >
              Go to the queue
            </a>
          </div>
        } @else if (loadState() === 'failed') {
          <tal-error-state
            title="We could not load your delivery"
            description="Check your connection and try again."
            (retry)="load()"
          />
        } @else {
          <tal-spinner label="Loading your delivery" />
        }
      </section>
    }
  `,
})
export class ActiveDeliveryPage {
  private readonly deliveriesApi = inject(DeliveriesApiService);
  private readonly availability = inject(AvailabilityStore);
  private readonly queueNotice = inject(QueueNoticeStore);
  private readonly router = inject(Router);
  private readonly dialog = inject(DialogService);
  private readonly injector = inject(Injector);
  private readonly stepHeading = viewChild<ElementRef<HTMLElement>>('stepHeading');
  private readonly poller = createPollScheduler({
    intervalMs: inject(DELIVERY_POLL_INTERVALS).activeDeliveryPollMs,
    poll: () => void this.load(),
  });
  /** The read in flight, if any: a second read waits for it instead of starting another. */
  private inflight: Promise<void> | null = null;

  protected readonly notice = signal('');
  /** The command in flight; while set, no other action can start (single-flight, user story 40). */
  protected readonly pending = signal<LifecycleAction | SecondaryAction | null>(null);
  protected readonly delivery = signal<ActiveDeliveryResponse | null>(null);
  protected readonly loadState = signal<ActiveLoadState>('loading');
  /** The server refused this account (403): the access-unavailable view, with no retry (catalogue #32). */
  protected readonly accessDenied = computed(() => this.loadState() === 'denied');
  /** A re-read failed while an older state is shown. */
  protected readonly refreshFailed = signal(false);

  protected readonly statusText = computed(() => {
    const current = this.delivery();
    return current === null ? '' : (DELIVERY_STATUS_COPY[current.status] ?? 'Status unknown');
  });
  /** The primary lifecycle action for the current status (design action matrix), or null when read-only. */
  protected readonly step = computed<LifecycleStep | null>(() => {
    const current = this.delivery();
    return current === null ? null : lifecycleStep(current);
  });
  /** Release before pickup, failure after it; never both (design D17). */
  protected readonly secondary = computed<SecondaryAction | null>(() => {
    const status = this.delivery()?.status;
    if (status === 'Assigned' || status === 'ArrivedAtRestaurant') return 'release';
    if (status === 'PickedUp' || status === 'OutForDelivery') return 'fail';
    return null;
  });
  protected readonly kitchenStatus = computed(() => {
    const current = this.delivery();
    return current === null ? '' : (KITCHEN_STATUS_COPY[current.fulfillmentStatus] ?? 'Kitchen status unknown');
  });
  protected readonly pickupAddress = computed(() => {
    const current = this.delivery();
    return current === null
      ? ''
      : addressLine(current.pickupStreet, current.pickupBuildingNumber, current.pickupFloor, current.pickupCity);
  });
  protected readonly dropOffAddress = computed(() => {
    const current = this.delivery();
    return current === null
      ? ''
      : addressLine(current.dropOffStreet, current.dropOffBuildingNumber, current.dropOffFloor, current.dropOffCity);
  });

  constructor() {
    void this.load();
  }

  /** Reads the active delivery; while a read runs, a second call joins it. */
  protected load(): Promise<void> {
    this.inflight ??= this.read().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  /**
   * Runs one forward lifecycle command, then re-reads the delivery whatever happened (user story 41). Never retried:
   * a failure explains itself and shows what the server recorded (stories 42, 43). Focus moves to the step heading,
   * because the pressed button has been replaced or disabled.
   */
  protected async advance(action: LifecycleAction): Promise<void> {
    const current = this.delivery();
    if (current === null || this.pending() !== null) return;
    this.pending.set(action);
    this.notice.set('');
    try {
      await firstValueFrom(this.command(action, current.id));
      if (action === 'deliver') {
        await this.leaveForQueue('Delivered. You can claim your next delivery.');
        return;
      }
    } catch (error) {
      this.notice.set(stepNotice(isDeliveryError(error) ? error : null));
    }
    await this.reload();
    this.pending.set(null);
    afterNextRender(() => this.stepHeading()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Release (D17): confirmed first, no reason asked; dismissing the dialog makes no call. */
  protected confirmRelease(): void {
    if (this.pending() !== null) return;
    this.dialog
      .openModal<boolean, undefined, ReleaseDialogComponent>(ReleaseDialogComponent, {
        ariaLabel: 'Release this delivery',
        autoFocus: 'marked',
      })
      .closed.subscribe((release) => {
        if (release === true) void this.release();
      });
  }

  /** Delivery Failure (D8, D17): the reason dialog sends the report; it stays open while the server refuses it. */
  protected reportFailure(): void {
    if (this.pending() !== null) return;
    this.dialog.openModal<boolean, FailureReportDialogData, FailureReportDialogComponent>(
      FailureReportDialogComponent,
      { ariaLabel: 'Report a failed delivery', data: { submit: (body) => this.fail(body) } },
    );
  }

  /**
   * Sends the failure report once. A validation refusal or a failure to reach the server keeps the dialog and the
   * agent's text (story 49) and is never retried; a refusal because the delivery moved on closes it and re-reads.
   */
  private async fail(body: FailDeliveryBody): Promise<FailureReportOutcome> {
    const current = this.delivery();
    if (current === null || this.pending() !== null) return { kind: 'close' };
    this.pending.set('fail');
    this.notice.set('');
    try {
      await firstValueFrom(this.deliveriesApi.failDelivery({ deliveryId: current.id, failDeliveryBody: body }));
      await this.leaveForQueue('Failure reported. Operations will follow up on this order.');
      return { kind: 'close' };
    } catch (error) {
      const refusal = isDeliveryError(error) ? error : null;
      const keep = failureKeepMessage(refusal);
      if (keep !== null) {
        this.pending.set(null);
        return { kind: 'keep', message: keep };
      }
      this.notice.set(stepNotice(refusal));
    }
    await this.reload();
    this.pending.set(null);
    return { kind: 'close' };
  }

  private async release(): Promise<void> {
    const current = this.delivery();
    if (current === null || this.pending() !== null) return;
    this.pending.set('release');
    this.notice.set('');
    try {
      await firstValueFrom(this.deliveriesApi.releaseDelivery({ deliveryId: current.id }));
      await this.leaveForQueue('Released. The delivery is back in the queue for another agent.');
      return;
    } catch (error) {
      this.notice.set(stepNotice(isDeliveryError(error) ? error : null));
    }
    await this.reload();
    this.pending.set(null);
  }

  /**
   * The delivery is finished for this agent (delivered, released or failed): re-read the Availability, which the
   * server has changed, then go to the queue, which shows the message (design D17, catalogue #55).
   */
  private async leaveForQueue(message: string): Promise<void> {
    await this.availability.refresh();
    this.queueNotice.leave({ heading: message });
    await this.router.navigateByUrl('/queue');
  }

  /** A fresh read after a command: a read that started before the command may be stale, so wait it out first. */
  private async reload(): Promise<void> {
    await this.inflight;
    await this.load();
  }

  private command(action: LifecycleAction, deliveryId: number): Observable<DeliveryIdResponse> {
    switch (action) {
      case 'arrive':
        return this.deliveriesApi.arrivedAtRestaurant({ deliveryId });
      case 'pickUp':
        return this.deliveriesApi.pickUpOrder({ deliveryId });
      case 'outForDelivery':
        return this.deliveriesApi.outForDelivery({ deliveryId });
      case 'deliver':
        return this.deliveriesApi.deliverOrder({ deliveryId });
    }
  }

  /**
   * One read of the active delivery. Polling (D15, every `activeDeliveryPollMs`) goes on while there is a step to
   * take, so "Picked up" turns on by itself when the kitchen is ready; it stops at a terminal or unknown status and
   * when there is no active delivery (Reload or Try again reads again), and backs off after a failed read.
   */
  private async read(): Promise<void> {
    if (this.delivery() === null) this.loadState.set('loading');
    let ok = true;
    try {
      const current = await firstValueFrom(this.deliveriesApi.getActiveDelivery());
      this.delivery.set(current);
      this.loadState.set('loaded');
    } catch (error) {
      if (isDeliveryError(error) && error.code === DeliveryErrorCode.DeliveryNotFound) {
        this.delivery.set(null);
        this.loadState.set('none');
      } else if (isAccessDenied(error)) {
        // The server refused this account (403): Sign out only; asking again gets the same answer, so stop polling.
        this.delivery.set(null);
        this.loadState.set('denied');
        this.poller.settled(false, false);
        return;
      } else {
        ok = false;
        this.loadState.set('failed');
      }
    }
    this.refreshFailed.set(!ok && this.delivery() !== null);
    this.poller.settled(ok, !ok || this.step() !== null);
  }
}

/**
 * The design's action matrix, from the delivery's `status` and `fulfillmentStatus` only. The pickup gate is a UX
 * affordance (D16): the backend still decides, and a 409 `FulfillmentNotReady` is handled on the action.
 */
function lifecycleStep(delivery: ActiveDeliveryResponse): LifecycleStep | null {
  switch (delivery.status) {
    case 'Assigned':
      return { action: 'arrive', label: 'Arrived at restaurant', enabled: true };
    case 'ArrivedAtRestaurant':
      return { action: 'pickUp', label: 'Picked up', enabled: delivery.fulfillmentStatus === 'ReadyForPickup' };
    case 'PickedUp':
      return { action: 'outForDelivery', label: 'Out for delivery', enabled: true };
    case 'OutForDelivery':
      return { action: 'deliver', label: 'Delivered', enabled: true };
    default:
      return null;
  }
}

/** The message after a refused or failed step (D16, D22): the typed code only, never the status or message text. */
function stepNotice(error: DeliveryError | null): string {
  if (error?.isNetworkError) {
    return 'We could not reach the server. Check the step below before you try again.';
  }
  switch (error?.code) {
    case DeliveryErrorCode.FulfillmentNotReady:
      return 'The kitchen has not marked the order ready yet. Wait for it, then tap "Picked up".';
    case DeliveryErrorCode.InvalidDeliveryStatusTransitionException:
    case DeliveryErrorCode.DeliveryTerminalStateException:
    case DeliveryErrorCode.DeliveryNotAssignedException:
    case DeliveryErrorCode.ConcurrencyConflict:
      return 'This delivery changed before your step was recorded. This is its current state.';
    default:
      return 'We could not record this step. This is the delivery as the server has it.';
  }
}

/**
 * The message shown inside the failure dialog when the report should stay open with the agent's text, or null when
 * the delivery itself moved on (the dialog closes and the page explains and re-reads).
 */
function failureKeepMessage(error: DeliveryError | null): string | null {
  if (error?.isNetworkError) return 'We could not reach the server. Your report was not sent; try again.';
  switch (error?.code) {
    case DeliveryErrorCode.ReasonCodeNotAllowedException:
    case DeliveryErrorCode.ReasonCodeRequiredException:
    case DeliveryErrorCode.ReasonNoteRequiredException:
    case DeliveryErrorCode.ReasonNoteTooLongException:
      return `The server could not accept this report. ${error.detail ?? 'Check the reason and the note.'}`;
    case DeliveryErrorCode.InvalidDeliveryStatusTransitionException:
    case DeliveryErrorCode.DeliveryTerminalStateException:
    case DeliveryErrorCode.DeliveryNotAssignedException:
    case DeliveryErrorCode.DeliveryNotFound:
    case DeliveryErrorCode.ConcurrencyConflict:
      return null;
    default:
      return 'We could not send this report. Your text is kept; try again.';
  }
}
