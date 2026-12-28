import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, DestroyRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  ActiveDeliveryResponse,
  DeliveriesApiService,
  DeliveryHistoryResponse,
  FailDeliveryBody,
} from '@talabat/api-delivery';
import {
  ButtonComponent,
  DialogService,
  ErrorStateComponent,
  OrderRingComponent,
  OrderRingSegments,
  SlideComponent,
  SpinnerComponent,
  TicketComponent,
} from '@talabat/shared-ui';
import { CountPipe, createPollScheduler } from '@talabat/shared-util';
import { firstValueFrom } from 'rxjs';

import { AvailabilityStore } from '../../core/availability/availability.store';
import { DELIVERY_POLL_INTERVALS } from '../../core/config/delivery-poll-intervals';
import { DoorStore } from '../../core/door/door.store';
import { DeliveryError } from '../../core/errors/delivery-error';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';
import { isAccessDenied } from '../../core/errors/is-access-denied';
import { isDeliveryError } from '../../core/errors/is-delivery-error';
import { LastDelivery } from '../../core/last-delivery/last-delivery';
import { LastDeliveryStore } from '../../core/last-delivery/last-delivery.store';
import { QueueNotice } from '../../core/notices/queue-notice';
import { QueueNoticeStore } from '../../core/notices/queue-notice.store';
import { AccessUnavailableComponent } from '../../ui/access-unavailable.component';
import { capitalized } from '../../ui/capitalized';
import { CashPipe } from '../../ui/cash.pipe';
import { CONNECTION_LOST } from '../../ui/connection-lost';
import { FailureReportDialogComponent } from '../../ui/failure-report-dialog.component';
import { FailureReportDialogData } from '../../ui/failure-report-dialog-data';
import { FailureReportOutcome } from '../../ui/failure-report-outcome';
import { IconComponent } from '../../ui/icon.component';
import { kitchenStage } from '../../ui/kitchen-stage';
import { StaleNoticeComponent } from '../../ui/stale-notice.component';
import { StatePanelComponent } from '../../ui/state-panel.component';
import { AddressBlockComponent } from './address-block.component';
import { Ending } from './ending';
import { endingOf } from './ending-of';
import { ReleaseDialogComponent } from './release-dialog.component';
import { StepHeaderComponent } from './step-header.component';
import { stepNotice } from './step-notice';

/** Where the last read of the active delivery stands; `none` is the 404 "no active delivery" answer. */
type ActiveLoadState = 'loading' | 'failed' | 'denied' | 'none' | 'loaded';

/** The one question the screen answers (board 66), from the server's `status`; only the door is known on the phone. */
type Step = 'collect' | 'counter' | 'half-pickup' | 'way' | 'door' | 'nothing';

type Command = 'arrivedAtRestaurant' | 'pickUpOrder' | 'outForDelivery' | 'deliverOrder';
type Action = 'arrive' | 'bag' | 'leave' | 'deliver' | 'release' | 'fail';

/** What each forward step sends, in order (specs/008 D22: the bag is two commands). */
const COMMANDS: Readonly<Record<'arrive' | 'bag' | 'leave' | 'deliver', readonly Command[]>> = {
  arrive: ['arrivedAtRestaurant'],
  bag: ['pickUpOrder', 'outForDelivery'],
  leave: ['outForDelivery'],
  deliver: ['deliverOrder'],
};

/** From here on a dialog sits in the middle; below it, it rises from the bottom edge. */
const WIDE_SCREEN = '(min-width: 48rem)';

/**
 * The Delivery screen (boards 66 and 67; specs/007 D7, D15–D17; specs/008 D19, D22–D26). Every value on it comes from
 * `GET /api/agent/deliveries/active`; a 404 `DeliveryNotFound` is the "no active delivery" answer, not an error.
 *
 * - One question per screen, and one action that moves the order on. The two steps nobody can undo are slides.
 * - Every command is single-flight, is never sent again by itself, and is followed by a fresh read. While one runs,
 *   polls are ignored: they could show half of it.
 * - An answer that got lost isn't a refusal. The delivery, or History when it is gone, says what the server recorded.
 * - When the delivery disappears, History says why (D25).
 */
@Component({
  selector: 'tal-active-delivery-page',
  imports: [
    AccessUnavailableComponent,
    AddressBlockComponent,
    ButtonComponent,
    CashPipe,
    CountPipe,
    ErrorStateComponent,
    IconComponent,
    OrderRingComponent,
    RouterLink,
    SlideComponent,
    SpinnerComponent,
    StaleNoticeComponent,
    StatePanelComponent,
    StepHeaderComponent,
    TicketComponent,
  ],
  template: `
    @if (accessDenied()) {
      <tal-access-unavailable class="tal-ops-body tal-ops-body--first" />
    } @else {
      <section class="flex flex-1 flex-col" data-testid="active-delivery">
        @if (delivery(); as current) {
          <tal-step-header
            [heading]="header().heading"
            [eyebrow]="header().eyebrow"
            [orderId]="step() === 'counter' || step() === 'half-pickup' ? null : current.orderId"
            [filled]="header().filled"
            [ringState]="header().ready ? 'ready' : 'active'"
            [canGoBack]="step() === 'door'"
            (back)="leaveDoor()"
          />
        } @else if (ending(); as end) {
          <div class="tal-ops-ending tal-on-night">
            <tal-order-ring [filled]="endingSegments()" state="ended" [size]="120" />
            <h1 #endingHeading class="tal-ops-big" tabindex="-1">{{ end.heading }}</h1>
            @if (end.reason) {
              <p class="m-0">{{ end.reason }}</p>
            }
          </div>
        }
        <div class="tal-ops-body" [class.tal-ops-body--first]="delivery() === null && ending() === null">
          <p
            class="m-0 font-semibold"
            [class.mb-4]="notice() !== ''"
            data-testid="active-notice"
            role="status"
            aria-live="polite"
          >{{ notice() }}</p>
          @if (delivery(); as current) {
            @if (refreshFailed()) {
              <tal-stale-notice class="mb-4 block" [since]="readAt()" />
            }
            <div [class.tal-ops-grey]="refreshFailed()">
              @switch (step()) {
                @case ('collect') {
                  <tal-address-block
                    [street]="current.pickupStreet"
                    [building]="current.pickupBuildingNumber"
                    [floor]="current.pickupFloor"
                    [city]="current.pickupCity"
                  />
                }
                @case ('way') {
                  <tal-address-block
                    [street]="current.dropOffStreet"
                    [building]="current.dropOffBuildingNumber"
                    [floor]="current.dropOffFloor"
                    [city]="current.dropOffCity"
                  />
                  @if (phone(); as number) {
                    <a class="tal-button tal-button--secondary mt-3 w-full" [href]="'tel:' + number">
                      <tal-icon name="phone" [size]="22" />Call {{ customer() }}
                    </a>
                  }
                  <p class="tal-ops-card tal-ops-card--mint mt-5">
                    <tal-icon name="cash" [size]="28" />
                    <span>
                      <strong class="block">Collect {{ current.orderTotal | talCash }} in cash</strong>
                      <span class="block text-sm">{{ current.dishCount | talCount: 'dish' : 'dishes' }} from {{ current.restaurantName }}</span>
                    </span>
                  </p>
                }
                @case ('door') {
                  <div class="py-3 text-center">
                    <p class="m-0 font-semibold">Take from {{ customer() }}</p>
                    @let cash = current.orderTotal | talCash: 'number';
                    <p class="tal-ops-huge" data-testid="cash" [style.--characters]="cash.length">{{ cash }}</p>
                    <p class="m-0 font-semibold">Egyptian pounds, cash</p>
                  </div>
                  <p class="tal-ops-card tal-ops-card--mint mt-5">
                    <tal-icon name="bag" [size]="28" />
                    <span>
                      <strong class="block">Hand over {{ current.dishCount | talCount: 'dish' : 'dishes' }}</strong>
                      <span class="block text-sm">from {{ current.restaurantName }}</span>
                    </span>
                  </p>
                }
                @case ('nothing') {
                  <p class="m-0">There’s nothing to do on this order from here.</p>
                }
                @default {
                  <tal-ticket behind="canvas" data-testid="bag">
                    <p class="tal-ops-huge text-center" [style.--characters]="current.orderId.toString().length"><span class="sr-only">Order </span>{{ current.orderId }}</p>
                    <p class="mb-2 mt-0 text-center text-lg font-semibold">for {{ customer() }}</p>
                    <p ticket-stub class="m-0 text-center font-semibold">{{ current.dishCount | talCount: 'dish' : 'dishes' }}</p>
                  </tal-ticket>
                }
              }
              @if (step() === 'collect' || step() === 'counter') {
                <div role="status" data-testid="kitchen-status">
                  <p class="tal-ops-card tal-ops-card--saffron mt-5">
                    <tal-order-ring class="shrink-0" [filled]="kitchen().filled" [state]="kitchen().state" [size]="64" />
                    <span>
                      <strong class="tal-ops-title block">{{ kitchen().heading }}</strong>
                      <span class="block">
                        @if (step() === 'collect') {
                          {{ current.dishCount | talCount: 'dish' : 'dishes' }}, {{ current.orderTotal | talCash }} to collect
                        } @else if (bagIsReady()) {
                          Match the number on the bag.
                        } @else {
                          This changes by itself.
                        }
                      </span>
                    </span>
                  </p>
                </div>
              } @else if (step() === 'half-pickup') {
                <p class="tal-ops-card tal-ops-card--saffron mt-5">
                  <tal-icon name="warning" [size]="28" />
                  <span>
                    <strong class="block">One step is missing</strong>
                    <span class="block text-sm">We saved your pickup, but not that you left.</span>
                  </span>
                </p>
              }
            </div>
            <div class="mt-auto pt-6">
              @if (step() === 'nothing') {
                <tal-button class="tal-button--fluid" variant="secondary" (pressed)="load()">Reload</tal-button>
              } @else {
                <div data-testid="primary-action">
                  @switch (step()) {
                    @case ('collect') {
                      <tal-button class="tal-button--fluid" size="lg" [disabled]="pending() !== null" [busy]="pending() === 'arrive'" (pressed)="advance('arrive')">
                        I’m at {{ current.restaurantName }}
                      </tal-button>
                    }
                    @case ('counter') {
                      @if (bagIsReady()) {
                        <tal-slide label="I have the bag" [disabled]="pending() !== null && pending() !== 'bag'" [busy]="pending() === 'bag'" (confirmed)="advance('bag')" />
                      } @else {
                        <tal-button class="tal-button--fluid" size="lg" disabled>Wait for the bag</tal-button>
                      }
                    }
                    @case ('half-pickup') {
                      <tal-button class="tal-button--fluid" size="lg" [disabled]="pending() !== null" [busy]="pending() === 'leave'" (pressed)="advance('leave')">
                        I’m on my way to {{ customer() }}
                      </tal-button>
                    }
                    @case ('way') {
                      <tal-button class="tal-button--fluid" size="lg" [disabled]="pending() !== null" (pressed)="arriveAtDoor()">I’m at the door</tal-button>
                    }
                    @case ('door') {
                      <tal-slide label="Cash in, food out" tone="success" [disabled]="pending() !== null && pending() !== 'deliver'" [busy]="pending() === 'deliver'" (confirmed)="advance('deliver')" />
                    }
                  }
                </div>
                <div class="mt-2 text-center" data-testid="secondary-action">
                  @if (step() === 'collect' || step() === 'counter') {
                    <button type="button" class="tal-ops-text-button" [disabled]="pending() !== null" (click)="confirmRelease()">Give this order back</button>
                  } @else {
                    <button type="button" class="tal-ops-text-button" [disabled]="pending() !== null" (click)="reportFailure()">I can’t deliver this</button>
                  }
                </div>
              }
            </div>
          } @else if (ending(); as end) {
            <p class="mx-auto mb-0 mt-4 max-w-xs text-center text-lg">
              {{ end.advice }}
              @if (canTakeAnother()) {
                You can take another order now.
              }
            </p>
            <a class="tal-button tal-button--primary tal-button--size-lg mt-auto w-full" routerLink="/queue">See what’s waiting</a>
          } @else if (loadState() === 'none') {
            <tal-state-panel icon="bike" heading="You have no order right now" detail="Take one from Work." [level]="1">
              <a class="tal-button tal-button--primary mt-2 w-full" routerLink="/queue">See what’s waiting</a>
            </tal-state-panel>
          } @else {
            <h1 class="tal-ops-page-title">Delivery</h1>
            @if (loadState() === 'failed') {
              <tal-error-state
                title="We couldn’t load your delivery"
                description="Check your connection and try again."
                (retry)="load()"
              />
            } @else {
              <tal-spinner label="Loading your delivery" />
            }
          }
        </div>
      </section>
    }
  `,
})
export class ActiveDeliveryPage {
  private readonly deliveriesApi = inject(DeliveriesApiService);
  private readonly availability = inject(AvailabilityStore);
  private readonly door = inject(DoorStore);
  private readonly lastDelivery = inject(LastDeliveryStore);
  private readonly queueNotice = inject(QueueNoticeStore);
  private readonly router = inject(Router);
  private readonly dialog = inject(DialogService);
  private readonly breakpoints = inject(BreakpointObserver);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly stepHeader = viewChild(StepHeaderComponent);
  private readonly endingHeading = viewChild<{ readonly nativeElement: HTMLElement }>('endingHeading');
  private readonly poller = createPollScheduler({
    intervalMs: inject(DELIVERY_POLL_INTERVALS).activeDeliveryPollMs,
    poll: () => {
      // A command reads the delivery itself when it is done.
      if (this.pending() === null) void this.load();
    },
  });
  /** The read in flight, if any: a second read waits for it instead of starting another. */
  private inflight: Promise<void> | null = null;
  /** Goes up with every command. A read that began before one may be stale, so its answer is dropped. */
  private commandCount = 0;
  /** A command was sent and nobody could say what became of it: ask the server before sending anything again. */
  private uncertain = false;
  /** The way out whose answer got lost: when the delivery is gone, it was this agent who gave it up. */
  private lostWayOut: 'release' | 'fail' | null = null;
  private openDialog: { close(): void } | null = null;

  protected readonly notice = signal('');
  /** The command in flight; while set, no other action can start. */
  protected readonly pending = signal<Action | null>(null);
  protected readonly delivery = signal<ActiveDeliveryResponse | null>(null);
  protected readonly loadState = signal<ActiveLoadState>('loading');
  /** The delivery is gone, and this is why. */
  protected readonly ending = signal<Ending | null>(null);
  /** How far the order had got when it was last seen. */
  protected readonly endingSegments = signal<OrderRingSegments>(0);
  /** The server refused this account (403): the access-unavailable view, with no retry (specs/007, test 32). */
  protected readonly accessDenied = computed(() => this.loadState() === 'denied');
  /** A re-read failed while an older state is shown. */
  protected readonly refreshFailed = signal(false);
  protected readonly readAt = signal(Date.now());
  protected readonly canTakeAnother = computed(() => this.availability.status() === 'Available');

  protected readonly step = computed<Step>(() => {
    const current = this.delivery();
    switch (current?.status) {
      case 'Assigned':
        return 'collect';
      case 'ArrivedAtRestaurant':
        return 'counter';
      case 'PickedUp':
        return 'half-pickup';
      case 'OutForDelivery':
        return this.door.isAt(current.id) ? 'door' : 'way';
      default:
        return 'nothing';
    }
  });
  /** The pickup gate is only a help (specs/007 D16): the backend still decides, and may answer `FulfillmentNotReady`. */
  protected readonly bagIsReady = computed(() => this.delivery()?.fulfillmentStatus === 'ReadyForPickup');
  protected readonly kitchen = computed(() => {
    const status = this.delivery()?.fulfillmentStatus ?? 'AwaitingRestaurant';
    const stage = kitchenStage(status);
    if (status === 'Preparing') return { ...stage, heading: 'Still cooking' };
    return { ...stage, heading: status === 'ReadyForPickup' ? 'It’s ready' : stage.label };
  });
  protected readonly customer = computed(() => this.delivery()?.customerFirstName.trim() || 'the customer');
  protected readonly phone = computed(() => this.delivery()?.customerPhoneNumber?.trim() || null);

  protected readonly header = computed(() => {
    const current = this.delivery();
    const kitchen = this.kitchen();
    const place = current?.restaurantName ?? '';
    const customer = capitalized(this.customer());
    const floor = current?.dropOffFloor?.trim();
    const cooking = { filled: kitchen.filled, ready: kitchen.state === 'ready' };
    switch (this.step()) {
      case 'collect':
        return { eyebrow: 'Collect it from', heading: place, ...cooking };
      case 'counter':
        return { eyebrow: `At ${place}`, heading: this.bagIsReady() ? 'Your bag is ready' : 'Ask for this bag', ...cooking };
      case 'half-pickup':
        return { eyebrow: `At ${place}`, heading: 'You have the bag', filled: 2 as const, ready: true };
      case 'way':
        return { eyebrow: 'Take it to', heading: customer, filled: 3 as const, ready: false };
      case 'door':
        return { eyebrow: 'At the door', heading: floor ? `${customer}, floor ${floor}` : customer, filled: 3 as const, ready: false };
      default:
        return { eyebrow: place, heading: 'Nothing to do now', filled: 0 as const, ready: false };
    }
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

  /** "I'm at the door" (specs/008 D23): only this phone knows. */
  protected arriveAtDoor(): void {
    const current = this.delivery();
    if (current === null || this.pending() !== null) return;
    this.notice.set('');
    this.door.arrive(current.id);
    this.focusHeading();
  }

  protected leaveDoor(): void {
    if (this.pending() !== null) return;
    this.door.leave();
    this.focusHeading();
  }

  /**
   * Runs one forward step, then reads the delivery whatever happened. Nothing is sent again by itself: a failure
   * explains itself and shows what the server recorded. The focus moves to the heading, because the control that was
   * used is gone or disabled.
   */
  protected async advance(action: 'arrive' | 'bag' | 'leave' | 'deliver'): Promise<void> {
    const before = this.begin(action);
    if (before === null) return;
    if (this.uncertain && !(await this.stillStandsAt(before))) {
      this.finish();
      return;
    }

    let error: DeliveryError | null = null;
    let failed = false;
    try {
      for (const command of COMMANDS[action]) {
        await firstValueFrom(this.deliveriesApi[command]({ deliveryId: before.id }));
      }
      if (action === 'deliver') {
        await this.leaveForWork(deliveredNotice(before, await this.isOnlineAgain()));
        return;
      }
    } catch (caught) {
      failed = true;
      error = isDeliveryError(caught) ? caught : null;
    }

    await this.reload();
    const now = this.delivery();
    if (failed && now !== null && !explainsItself(action, error, before, now)) this.notice.set(stepNotice(error));
    this.finish();
  }

  /** *Release* (specs/007 D17): confirmed first, no reason asked; dismissing the dialog makes no call. */
  protected confirmRelease(): void {
    const current = this.delivery();
    if (current === null || this.pending() !== null) return;
    const config = {
      ariaLabel: `Give order #${current.orderId} back`,
      autoFocus: 'marked' as const,
      data: current.orderId,
    };
    const ref = this.breakpoints.isMatched(WIDE_SCREEN)
      ? this.dialog.openModal<boolean, number, ReleaseDialogComponent>(ReleaseDialogComponent, config)
      : this.dialog.openSheet<boolean, number, ReleaseDialogComponent>(ReleaseDialogComponent, config);
    this.openDialog = ref;
    ref.closed.subscribe((release) => {
      if (release === true) void this.release();
    });
  }

  /** Delivery Failure (specs/007 D8, D17): the sheet sends the reason, and stays open while the server refuses it. */
  protected reportFailure(): void {
    const current = this.delivery();
    if (current === null || this.pending() !== null) return;
    const config = {
      ariaLabel: `Why can’t you deliver order #${current.orderId}?`,
      data: { orderId: current.orderId, customer: this.customer(), submit: (body: FailDeliveryBody) => this.fail(body) },
    };
    this.openDialog = this.breakpoints.isMatched(WIDE_SCREEN)
      ? this.dialog.openModal<boolean, FailureReportDialogData, FailureReportDialogComponent>(FailureReportDialogComponent, config)
      : this.dialog.openSheet<boolean, FailureReportDialogData, FailureReportDialogComponent>(FailureReportDialogComponent, config);
  }

  /**
   * Sends the reason once. A refused reason keeps the sheet and the agent's words. A lost answer is looked up first:
   * the sheet stays only while the server still has the delivery with this agent.
   */
  private async fail(body: FailDeliveryBody): Promise<FailureReportOutcome> {
    const before = this.begin('fail');
    if (before === null) return { kind: 'close' };
    try {
      await firstValueFrom(this.deliveriesApi.failDelivery({ deliveryId: before.id, failDeliveryBody: body }));
      await this.availability.refresh();
      await this.leaveForWork(closedNotice(before));
      return { kind: 'close' };
    } catch (caught) {
      const refusal = isDeliveryError(caught) ? caught : null;
      const keep = failureKeepMessage(refusal);
      if (keep !== null && !isLost(refusal)) {
        this.pending.set(null);
        this.poller.settled({ ok: true });
        return { kind: 'keep', message: keep };
      }
      if (keep !== null) this.lostWayOut = 'fail';
      await this.reload();
      this.lostWayOut = null;
      const gone = this.delivery() === null;
      if (keep !== null && !gone) {
        this.pending.set(null);
        return { kind: 'keep', message: keep };
      }
      if (!gone) this.notice.set(stepNotice(refusal));
    }
    this.finish();
    return { kind: 'close' };
  }

  private async release(): Promise<void> {
    const before = this.begin('release');
    if (before === null) return;
    try {
      await firstValueFrom(this.deliveriesApi.releaseDelivery({ deliveryId: before.id }));
      await this.availability.refresh();
      await this.leaveForWork(releasedNotice(before));
      return;
    } catch (caught) {
      const refusal = isDeliveryError(caught) ? caught : null;
      if (isLost(refusal)) this.lostWayOut = 'release';
      await this.reload();
      this.lostWayOut = null;
      if (this.delivery() !== null) this.notice.set(stepNotice(refusal));
    }
    this.finish();
  }

  /** Takes the single command slot, or returns null when it is taken or there is no delivery. */
  private begin(action: Action): ActiveDeliveryResponse | null {
    const current = this.delivery();
    if (current === null || this.pending() !== null) return null;
    this.pending.set(action);
    this.commandCount += 1;
    this.notice.set('');
    return current;
  }

  private finish(): void {
    this.pending.set(null);
    this.focusHeading();
  }

  /** After a command nobody could follow up: true only when the server says the delivery is where the agent sees it. */
  private async stillStandsAt(before: ActiveDeliveryResponse): Promise<boolean> {
    await this.reload();
    if (this.uncertain) {
      this.notice.set(CONNECTION_LOST);
      return false;
    }
    return this.delivery()?.status === before.status;
  }

  /** Re-reads the Availability, which the server changed with the delivery. */
  private async isOnlineAgain(): Promise<boolean> {
    await this.availability.refresh();
    return this.canTakeAnother();
  }

  /** The delivery is over for this agent: go to Work, which shows the message. */
  private async leaveForWork(notice: QueueNotice): Promise<void> {
    this.door.leave();
    this.lastDelivery.forget();
    this.queueNotice.leave(notice);
    // The agent may have opened another tab meanwhile: Work shows the message when they go there.
    if (this.destroyRef.destroyed) return;
    await this.router.navigateByUrl('/queue');
  }

  /** A fresh read after a command: a read that started before the command may be stale, so wait it out first. */
  private async reload(): Promise<void> {
    await this.inflight;
    await this.load();
    this.uncertain = this.refreshFailed();
  }

  /**
   * One read of the active delivery. Polling (specs/007 D15) goes on while there is a step to take, so the slide comes
   * back by itself when the food is ready. It stops at a terminal or unknown status and when there is no delivery, and
   * backs off after a failed read.
   */
  private async read(): Promise<void> {
    if (this.delivery() === null) this.loadState.set('loading');
    const startedAt = this.commandCount;
    let ok = true;
    try {
      const current = await firstValueFrom(this.deliveriesApi.getActiveDelivery());
      if (startedAt !== this.commandCount) return;
      this.readAt.set(Date.now());
      // A message about the step before says nothing about this one.
      if (current.status !== this.delivery()?.status) this.notice.set('');
      this.delivery.set(current);
      this.lastDelivery.remember(current);
      this.ending.set(null);
      this.loadState.set('loaded');
    } catch (error) {
      if (startedAt !== this.commandCount) return;
      if (isDeliveryError(error) && error.code === DeliveryErrorCode.DeliveryNotFound) {
        const last = this.delivery() ?? this.lastDelivery.forThisAgent();
        this.refreshFailed.set(false);
        this.poller.settled({ ok: true, keepPolling: false });
        if (last === null) this.loadState.set('none');
        else await this.explainWhereItWent(last);
        return;
      }
      if (isAccessDenied(error)) {
        // The server refused this account (403): Sign out only; asking again gets the same answer, so stop polling.
        this.delivery.set(null);
        this.loadState.set('denied');
        this.poller.settled({ ok: false, keepPolling: false });
        return;
      }
      ok = false;
      this.loadState.set('failed');
    }
    this.refreshFailed.set(!ok && this.delivery() !== null);
    this.poller.settled({ ok, keepPolling: !ok || this.step() !== 'nothing' });
  }

  /** The delivery this agent last saw is no longer active (specs/008 D25): History says what became of it. */
  private async explainWhereItWent(last: LastDelivery): Promise<void> {
    const wayOut = this.lostWayOut;
    const [history] = await Promise.all([this.readHistory(), this.availability.refresh()]);
    const record = history?.find((entry) => entry.id === last.id) ?? null;
    this.openDialog?.close();

    if (record?.status === 'Delivered') return this.leaveForWork(deliveredNotice(last, this.canTakeAnother()));
    if (wayOut === 'fail' && record?.status === 'Failed') return this.leaveForWork(closedNotice(last));
    // An order given back isn't in History (D28), so its absence there is the answer.
    if (wayOut === 'release' && history !== null && record === null) return this.leaveForWork(releasedNotice(last));

    // Nobody read it: the next visit says it.
    if (this.destroyRef.destroyed) return;
    this.door.leave();
    this.lastDelivery.forget();
    this.endingSegments.set(this.delivery() === null ? segmentsLastSeen(last) : this.header().filled);
    this.ending.set(endingOf(last, record));
    this.delivery.set(null);
    this.loadState.set('none');
    this.focusHeading();
  }

  /** Null when History can't answer. */
  private async readHistory(): Promise<readonly DeliveryHistoryResponse[] | null> {
    try {
      return await firstValueFrom(this.deliveriesApi.getDeliveryHistory());
    } catch {
      return null;
    }
  }

  private focusHeading(): void {
    if (this.destroyRef.destroyed) return;
    afterNextRender(
      () => {
        this.stepHeader()?.focus();
        this.endingHeading()?.nativeElement.focus();
      },
      { injector: this.injector },
    );
  }
}

/** Nobody knows whether the command arrived: the network dropped, or the answer had no code this app knows. */
function isLost(error: DeliveryError | null): boolean {
  return error === null || error.isNetworkError || error.code === DeliveryErrorCode.Unknown;
}

/** The new screen already says what happened: the lost step was saved after all, or half of the pickup was. */
function explainsItself(
  action: Action,
  error: DeliveryError | null,
  before: ActiveDeliveryResponse,
  now: ActiveDeliveryResponse,
): boolean {
  if (action === 'bag' && now.status === 'PickedUp') return true;
  return isLost(error) && now.status !== before.status;
}

/** The kitchen's progress isn't remembered over a reload, so before the pickup the ring claims nothing. */
function segmentsLastSeen(last: LastDelivery): OrderRingSegments {
  if (last.status === 'OutForDelivery') return 3;
  return last.status === 'PickedUp' ? 2 : 0;
}

function deliveredNotice(delivery: LastDelivery, online: boolean): QueueNotice {
  const heading = `#${delivery.orderId} is delivered`;
  return online ? { kind: 'delivered', heading, detail: 'You’re online again' } : { kind: 'delivered', heading };
}

function releasedNotice(delivery: LastDelivery): QueueNotice {
  return { heading: `You gave order #${delivery.orderId} back`, detail: 'Another agent can take it now.' };
}

function closedNotice(delivery: LastDelivery): QueueNotice {
  return { heading: `Order #${delivery.orderId} is closed`, detail: 'We saved why you couldn’t deliver it.' };
}

/**
 * The message shown inside the sheet when it should stay open with the agent's words, or null when the delivery itself
 * moved on (the sheet closes and the page explains and re-reads).
 */
function failureKeepMessage(error: DeliveryError | null): string | null {
  if (error?.isNetworkError) return CONNECTION_LOST;
  switch (error?.code) {
    case DeliveryErrorCode.ReasonCodeNotAllowedException:
    case DeliveryErrorCode.ReasonCodeRequiredException:
      return 'We couldn’t save this reason. Choose another one.';
    case DeliveryErrorCode.ReasonNoteRequiredException:
    case DeliveryErrorCode.ReasonNoteTooLongException:
      return 'We couldn’t save this reason. Check your note.';
    case DeliveryErrorCode.InvalidDeliveryStatusTransitionException:
    case DeliveryErrorCode.DeliveryTerminalStateException:
    case DeliveryErrorCode.DeliveryNotAssignedException:
    case DeliveryErrorCode.DeliveryNotFound:
    case DeliveryErrorCode.ConcurrencyConflict:
      return null;
    default:
      return 'We couldn’t save that. Your words are still here; try again.';
  }
}
