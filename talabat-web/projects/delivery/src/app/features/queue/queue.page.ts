import { Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DeliveriesApiService, PendingDeliveryResponse } from '@talabat/api-delivery';
import {
  ButtonComponent,
  ErrorStateComponent,
  OrderRingComponent,
  SpinnerComponent,
  StripComponent,
} from '@talabat/shared-ui';
import { createPollScheduler } from '@talabat/shared-util';
import { firstValueFrom } from 'rxjs';

import { AvailabilityCommandOutcome } from '../../core/availability/availability-command-outcome';
import { AvailabilityStore } from '../../core/availability/availability.store';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';
import { isAccessDenied } from '../../core/errors/is-access-denied';
import { isDeliveryError } from '../../core/errors/is-delivery-error';
import { QueueNotice } from '../../core/notices/queue-notice';
import { QueueNoticeStore } from '../../core/notices/queue-notice.store';
import { AccessUnavailableComponent } from '../../ui/access-unavailable.component';
import { IconComponent } from '../../ui/icon.component';
import { ScooterDrawingComponent } from '../../ui/scooter-drawing.component';
import { StaleNoticeComponent } from '../../ui/stale-notice.component';
import { StatePanelComponent } from '../../ui/state-panel.component';
import { timeOfDay } from '../../ui/time-of-day';
import { AvailabilityControlComponent } from './availability-control.component';
import { QueueCardComponent } from './queue-card.component';

type QueueLoadState = 'loading' | 'failed' | 'loaded';

/** A delivery as it stands on the screen: in the place it was first shown in, until the agent asks for the new list. */
interface ShownDelivery {
  readonly delivery: PendingDeliveryResponse;
  /** It left the server's list: another agent has it. */
  readonly taken: boolean;
}

/** A message above the list; some also offer the way on. */
interface WorkNotice extends QueueNotice {
  readonly next?: 'show-latest' | 'open-delivery';
}

/**
 * The Work screen (board 66; specs/007 D7, D9, D14; specs/008 D19–D21): the *Availability* switch above the *Queue*.
 *
 * The list never moves by itself. The *Queue* is read again every `queuePollMs` while the tab is visible, but a read
 * only updates the cards where they stand and greys the ones that are gone; new ones wait behind "Show 2 new". Only
 * then does the server's order (ready first, then oldest) apply again. The Availability is not polled (D14).
 *
 * *Claim* ("Take it") is enabled only while the server says `Available`, and one claim runs at a time. A refusal
 * branches on the typed code only. An answer that got lost is no refusal: the active delivery says whether it arrived.
 */
@Component({
  selector: 'tal-queue-page',
  imports: [
    AccessUnavailableComponent,
    AvailabilityControlComponent,
    ButtonComponent,
    ErrorStateComponent,
    IconComponent,
    OrderRingComponent,
    QueueCardComponent,
    RouterLink,
    ScooterDrawingComponent,
    SpinnerComponent,
    StaleNoticeComponent,
    StatePanelComponent,
    StripComponent,
  ],
  template: `
    @if (accessDenied()) {
      <tal-access-unavailable class="tal-ops-body" />
    } @else {
      <tal-availability-control
        [status]="availability.status()"
        [state]="availability.state()"
        [pending]="availability.commandPending()"
        (goOnline)="changeAvailability('online')"
        (goOffline)="changeAvailability('offline')"
        (retry)="availability.refresh()"
      />
      <div class="tal-ops-body bg-soft">
        <div #noticeBox data-testid="queue-notice" role="status" aria-live="polite" tabindex="-1">
          @if (notice(); as message) {
            <div class="mb-4">
              @if (message.kind === 'delivered') {
                <tal-strip [heading]="message.heading" [detail]="message.detail ?? null">
                  <tal-order-ring strip-start [filled]="4" [size]="48" />
                </tal-strip>
              } @else {
                <div class="tal-card p-4">
                  <p class="tal-ops-title">{{ message.heading }}</p>
                  @if (message.detail) {
                    <p class="m-0 mt-1 text-muted-ink">{{ message.detail }}</p>
                  }
                  @if (message.next === 'show-latest') {
                    <tal-button class="tal-button--fluid mt-3" variant="secondary" (pressed)="showLatest()">See what’s waiting</tal-button>
                  } @else if (message.next === 'open-delivery') {
                    <a class="tal-button tal-button--secondary mt-3 w-full" routerLink="/active">Look at Delivery</a>
                  }
                </div>
              }
            </div>
          }
        </div>
        @if (availability.status() === 'Suspended') {
          <tal-state-panel icon="lock" heading="You can’t take orders" detail="Your account is suspended. Contact the Otlob office." />
        } @else {
          <section class="flex flex-1 flex-col" data-testid="queue" aria-labelledby="queue-heading">
            @if (shown(); as list) {
              @if (list.length === 0) {
                <!-- The normal state between orders. New ones appear by themselves: nothing here can move. -->
                <div class="tal-ops-state">
                  <tal-scooter-drawing class="block w-40" />
                  <h2 #queueHeading id="queue-heading" class="tal-ops-title" tabindex="-1">Nothing is waiting</h2>
                  <p class="m-0 text-muted-ink">New orders show up here by themselves.</p>
                  @if (refreshFailed()) {
                    <tal-stale-notice [since]="readAt()" />
                  }
                </div>
              } @else {
                <!-- The row keeps its height, so neither the button nor the lost connection pushes the list down. -->
                <div class="tal-ops-list-head">
                  <div class="min-w-0">
                    <h2 #queueHeading id="queue-heading" class="tal-ops-title" tabindex="-1">{{ waitingTitle() }}</h2>
                    @if (refreshFailed()) {
                      <p class="m-0 text-sm font-semibold text-saffron-deep">Not up to date since {{ readTime() }}</p>
                    }
                  </div>
                  @if (newCount() > 0) {
                    <tal-button variant="secondary" (pressed)="showLatest()">
                      <span class="inline-flex items-center gap-2"><tal-icon name="plus" [size]="20" />Show {{ newCount() }} new</span>
                    </tal-button>
                  }
                </div>
                <ul class="m-0 flex list-none flex-col gap-3 p-0">
                  @for (item of list; track item.delivery.id) {
                    <li [attr.data-delivery-id]="item.delivery.id">
                      <tal-queue-card
                        [class.tal-ops-grey]="refreshFailed()"
                        [delivery]="item.delivery"
                        [now]="readAt()"
                        [taken]="item.taken"
                      >
                        <tal-button
                          class="tal-button--fluid mt-3"
                          [disabled]="!canClaim() || (claimingId() !== null && claimingId() !== item.delivery.id)"
                          [busy]="claimingId() === item.delivery.id"
                          (pressed)="claim(item.delivery.id)"
                        >
                          {{ claimLabel() }}
                        </tal-button>
                      </tal-queue-card>
                    </li>
                  }
                </ul>
              }
            } @else {
              <h2 id="queue-heading" class="sr-only">Waiting orders</h2>
              @if (queueState() === 'failed') {
                <tal-error-state
                  title="We couldn’t load the list"
                  description="Check your connection and try again."
                  (retry)="loadQueue()"
                />
              } @else {
                <tal-spinner label="Looking for work" />
              }
            }
            <p class="sr-only" role="status">{{ newCount() > 0 ? newCount() + ' new' : '' }}</p>
          </section>
        }
      </div>
    }
  `,
})
export class QueuePage {
  protected readonly availability = inject(AvailabilityStore);
  private readonly deliveriesApi = inject(DeliveriesApiService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly queueNotice = inject(QueueNoticeStore);
  private readonly noticeBox = viewChild<ElementRef<HTMLElement>>('noticeBox');
  private readonly queueHeading = viewChild<ElementRef<HTMLElement>>('queueHeading');
  private readonly poller = createPollScheduler({
    intervalMs: inject(DELIVERY_POLL_INTERVALS).queuePollMs,
    poll: () => void this.loadQueue(),
  });
  /** The read in flight, if any: a second read waits for it instead of starting another. */
  private inflight: Promise<void> | null = null;

  /** Starts with the message the Delivery screen left (delivered, given back, ended), if any. */
  protected readonly notice = signal<WorkNotice | null>(this.queueNotice.take());
  /** The server's list as last read, in the server's order. */
  private readonly latest = signal<readonly PendingDeliveryResponse[]>([]);
  /** The list on the screen, or null before the first read. */
  protected readonly shown = signal<readonly ShownDelivery[] | null>(null);
  protected readonly queueState = signal<QueueLoadState>('loading');
  /** The delivery whose claim is in flight; while set, no other claim can start. */
  protected readonly claimingId = signal<number | null>(null);
  /** A claim whose answer got lost, until the server can say who has that delivery. */
  private unsureClaim: number | null = null;
  /** The queue read refused this account (403). */
  private readonly queueDenied = signal(false);
  /** Either read was refused with 403: the access-unavailable view, with no retry (specs/007, test 32). */
  protected readonly accessDenied = computed(() => this.queueDenied() || this.availability.accessDenied());
  protected readonly canClaim = computed(() => this.availability.status() === 'Available');
  /** A re-read failed while an older list is shown. */
  protected readonly refreshFailed = signal(false);
  /** When the shown queue was read; the cards measure the waiting time against it. */
  protected readonly readAt = signal(Date.now());
  protected readonly readTime = computed(() => timeOfDay(new Date(this.readAt())));

  protected readonly newCount = computed(() => {
    const shown = new Set((this.shown() ?? []).map((item) => item.delivery.id));
    return this.latest().filter((delivery) => !shown.has(delivery.id)).length;
  });
  protected readonly waitingTitle = computed(() => {
    const waiting = (this.shown() ?? []).filter((item) => !item.taken).length;
    return waiting === 0 ? 'Nothing is waiting' : `${waiting} waiting`;
  });
  protected readonly claimLabel = computed(() => {
    switch (this.availability.status()) {
      case 'Available':
        return 'Take it';
      case 'Offline':
        return 'Go online to take it';
      case 'Busy':
        return 'Finish your delivery to take it';
      default:
        return 'Wait a moment';
    }
  });

  constructor() {
    // The answer to the last step may come after the agent opened this screen.
    effect(() => {
      if (this.queueNotice.waiting() !== null) this.notice.set(this.queueNotice.take());
    });
    void this.availability.refresh();
    void this.loadQueue();
  }

  /** Reads the pending list; while a read runs, a second call joins it. */
  protected loadQueue(): Promise<void> {
    this.inflight ??= this.readQueue().finally(() => {
      this.inflight = null;
    });
    return this.inflight;
  }

  /** Puts the server's list on the screen as it is now, because the agent asked for it. */
  protected showLatest(): void {
    this.notice.set(null);
    this.shown.set(this.latest().map((delivery) => ({ delivery, taken: false })));
    this.focusAfterRender(this.queueHeading);
  }

  /** Single-flight claim: a second tap (or another card) while one claim runs is ignored. */
  protected async claim(deliveryId: number): Promise<void> {
    if (this.claimingId() !== null || !this.canClaim()) return;
    this.claimingId.set(deliveryId);
    this.notice.set(null);
    try {
      await firstValueFrom(this.deliveriesApi.assignDelivery({ deliveryId }));
      await this.openActiveDelivery();
    } catch (error) {
      const code = isDeliveryError(error) ? error.code : DeliveryErrorCode.Unknown;
      const arrived = code === DeliveryErrorCode.Unknown ? await this.claimArrived(deliveryId) : 'no';
      if (arrived === 'yes') {
        await this.openActiveDelivery();
        return;
      }
      await Promise.all([
        code === DeliveryErrorCode.AgentNotAvailableException ? Promise.resolve() : this.reloadQueue(),
        code === DeliveryErrorCode.DeliveryAlreadyAssignedException ? Promise.resolve() : this.availability.refresh(),
      ]);
      if (arrived === 'unknown') {
        this.unsureClaim = deliveryId;
        this.notice.set(UNKNOWN_CLAIM);
      } else {
        const gone = this.queueState() === 'loaded' && !this.isWaiting(deliveryId);
        // Two agents tapped at the same moment: the server answers with a conflict, and the delivery is gone.
        const taken = code === DeliveryErrorCode.ConcurrencyConflict && gone;
        this.notice.set(claimNotice(taken ? DeliveryErrorCode.DeliveryAlreadyAssignedException : code));
        if (gone || code === DeliveryErrorCode.DeliveryAlreadyAssignedException) this.grey(deliveryId);
      }
      this.focusAfterRender(this.noticeBox);
    } finally {
      this.claimingId.set(null);
    }
  }

  protected async changeAvailability(target: 'online' | 'offline'): Promise<void> {
    this.notice.set(null);
    const outcome = target === 'online' ? await this.availability.goOnline() : await this.availability.goOffline();
    this.notice.set(availabilityNotice(outcome));
  }

  private async readQueue(): Promise<void> {
    this.queueState.set('loading');
    let ok = true;
    try {
      const list = await firstValueFrom(this.deliveriesApi.getPendingDeliveries());
      this.readAt.set(Date.now());
      this.show(list);
      this.queueState.set('loaded');
    } catch (error) {
      ok = false;
      this.queueState.set('failed');
      if (isAccessDenied(error)) {
        // Asking again gets the same answer, so polling stops with the view.
        this.queueDenied.set(true);
        this.poller.settled({ ok: false, keepPolling: false });
        return;
      }
    }
    this.refreshFailed.set(!ok && this.shown() !== null);
    this.poller.settled({ ok });
    if (ok && this.claimingId() === null) await this.settleUnsureClaim();
  }

  /** Every card keeps its place. Only an empty screen takes the new list at once: nothing on it can be tapped. */
  private show(list: readonly PendingDeliveryResponse[]): void {
    this.latest.set(list);
    const shown = this.shown();
    if (shown === null || shown.length === 0) {
      this.shown.set(list.map((delivery) => ({ delivery, taken: false })));
      return;
    }
    const byId = new Map(list.map((delivery) => [delivery.id, delivery]));
    this.shown.set(
      shown.map((item) => {
        const delivery = byId.get(item.delivery.id);
        // The one this agent is claiming leaves the list too, and nobody else took it.
        const mayBeMine = item.delivery.id === this.claimingId() || item.delivery.id === this.unsureClaim;
        return { delivery: delivery ?? item.delivery, taken: delivery === undefined && !mayBeMine };
      }),
    );
  }

  private isWaiting(deliveryId: number): boolean {
    return this.latest().some((delivery) => delivery.id === deliveryId);
  }

  /** The connection is back: find out what became of the claim whose answer got lost. */
  private async settleUnsureClaim(): Promise<void> {
    const deliveryId = this.unsureClaim;
    if (deliveryId === null) return;
    const arrived = await this.claimArrived(deliveryId);
    // The agent may have left, or tapped another card, while the server was asked.
    if (arrived === 'unknown' || this.destroyRef.destroyed || this.claimingId() !== null) return;
    this.unsureClaim = null;
    if (arrived === 'yes') return this.openActiveDelivery();
    if (!this.isWaiting(deliveryId)) this.grey(deliveryId);
    if (this.notice() !== UNKNOWN_CLAIM) return;
    this.notice.set(
      claimNotice(this.isWaiting(deliveryId) ? DeliveryErrorCode.Unknown : DeliveryErrorCode.DeliveryAlreadyAssignedException),
    );
  }

  /** This delivery is no longer there to take, whatever an older list said. */
  private grey(deliveryId: number): void {
    this.shown.update((shown) =>
      (shown ?? []).map((item) => (item.delivery.id === deliveryId ? { ...item, taken: true } : item)),
    );
  }

  /** A fresh read after a command: a read that started before the command may be stale, so wait it out first. */
  private async reloadQueue(): Promise<void> {
    await this.inflight;
    await this.loadQueue();
  }

  private async openActiveDelivery(): Promise<void> {
    await this.availability.refresh();
    await this.router.navigateByUrl('/active');
  }

  /** The answer to a claim got lost: ask the server whether this agent now has that delivery. */
  private async claimArrived(deliveryId: number): Promise<'yes' | 'no' | 'unknown'> {
    try {
      const active = await firstValueFrom(this.deliveriesApi.getActiveDelivery());
      return active.id === deliveryId ? 'yes' : 'no';
    } catch (error) {
      return isDeliveryError(error) && error.code === DeliveryErrorCode.DeliveryNotFound ? 'no' : 'unknown';
    }
  }

  /** The pressed button is gone, so the focus goes to what replaced it. */
  private focusAfterRender(target: () => ElementRef<HTMLElement> | undefined): void {
    if (this.destroyRef.destroyed) return;
    afterNextRender(() => target()?.nativeElement.focus(), { injector: this.injector });
  }
}

const UNKNOWN_CLAIM: WorkNotice = {
  heading: 'We don’t know yet if you got it',
  detail: 'The connection dropped. Look at Delivery before you take another.',
  next: 'open-delivery',
};

/** The message after an Availability command; the store has already re-read the Availability shown above it. */
function availabilityNotice(outcome: AvailabilityCommandOutcome): WorkNotice | null {
  switch (outcome) {
    case null:
      return null;
    case DeliveryErrorCode.InvalidDeliveryAgentStatusTransitionException:
    case DeliveryErrorCode.AgentNotAvailableException:
    case DeliveryErrorCode.ConcurrencyConflict:
      return { heading: 'We couldn’t change that', detail: 'It had already changed. This is how it stands now.' };
    default:
      return { heading: 'We couldn’t change that', detail: 'This is how it stands now. Try again.' };
  }
}

/** The message after a refused claim (specs/007 D22): from the typed code, never the status or the message text. */
function claimNotice(code: DeliveryErrorCode): WorkNotice {
  switch (code) {
    case DeliveryErrorCode.DeliveryAlreadyAssignedException:
      return { heading: 'Another agent took it', detail: 'Nothing was added to your work.', next: 'show-latest' };
    case DeliveryErrorCode.AgentNotAvailableException:
      return { heading: 'You can’t take an order right now', detail: 'This is how you stand now.' };
    default:
      return { heading: 'You didn’t get it', detail: 'Something went wrong. Nothing was added to your work.' };
  }
}
