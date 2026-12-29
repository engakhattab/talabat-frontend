import { CdkMenu, CdkMenuItem, CdkMenuTrigger } from '@angular/cdk/menu';
import { ConnectedPosition } from '@angular/cdk/overlay';
import { Component, booleanAttribute, computed, input, output } from '@angular/core';
import { OwnerActiveOrderResponse } from '@talabat/api-owner';
import { ButtonComponent, FixedNumberComponent, OrderRingComponent, OrderRingSegments, OrderRingState, TicketComponent } from '@talabat/shared-ui';
import { MoneyPipe, formatDateTime } from '@talabat/shared-util';

import { isUrgent } from '../../core/orders/is-urgent';
import { OrderStep } from '../../core/orders/order-step';
import { RefusalStep } from '../../core/orders/refusal-step';
import { waitingTime } from '../../core/orders/waiting-time';
import { IconComponent } from '../../ui/icon.component';
import { agentProgress } from './agent-progress';

interface Ring {
  readonly filled: OrderRingSegments;
  readonly state: OrderRingState;
  /** Null when the same words stand on the ticket. */
  readonly label: string | null;
}

interface NextStep {
  readonly step: OrderStep;
  readonly label: string;
}

/**
 * One order on the board (boards 30, 31, 38, 39 and 46): the food above the tear line, and below it the time left to answer
 * or the agent, with the one next step. It shows what it is given and sends nothing itself.
 */
@Component({
  selector: 'tal-order-ticket',
  imports: [
    ButtonComponent,
    CdkMenu,
    CdkMenuItem,
    CdkMenuTrigger,
    FixedNumberComponent,
    IconComponent,
    MoneyPipe,
    OrderRingComponent,
    TicketComponent,
  ],
  template: `
    <article
      class="ticket"
      [class.ticket--off]="off()"
      [attr.data-pointed]="pointed()"
      [attr.data-urgent]="urgent()"
      [attr.aria-labelledby]="headingId()"
    >
      <tal-ticket behind="canvas">
        <div class="flex items-center gap-2.5">
          <tal-order-ring class="ticket__ring" [filled]="ring().filled" [state]="ring().state" [label]="ring().label" [size]="42" />
          <h3 [id]="headingId()" class="tal-display m-0 text-[2.125rem]" tabindex="-1"><span class="sr-only">Order </span>{{ order().id }}</h3>
          <p class="m-0 ms-auto min-w-0 text-end text-[0.8125rem]">
            <span class="block font-semibold wrap-anywhere">{{ order().customerFirstName }}</span>
            <span class="block text-muted-ink"><bdi dir="ltr">{{ placedAt() }}</bdi></span>
          </p>
          @if (!waiting()) {
            <button
              type="button"
              class="ticket__more"
              [attr.aria-label]="'More for order ' + order().id"
              [disabled]="off() || busy()"
              [cdkMenuTriggerFor]="more"
              [cdkMenuPosition]="menuPosition"
            >
              <tal-icon name="dots" [size]="32" />
            </button>
          }
        </div>
        <ul class="ticket__dishes">
          @for (item of order().items; track item.productId) {
            <li class="flex gap-3">
              <span class="min-w-6 font-bold">{{ item.quantity }}</span>
              <span class="min-w-0 wrap-anywhere">{{ item.name }}</span>
            </li>
          }
        </ul>
        <p class="m-0 flex justify-between gap-3">
          <span class="text-[0.8125rem] text-muted-ink">Total</span>
          <span class="font-bold">{{ { amount: order().total, currency: 'EGP' } | talMoney }}</span>
        </p>

        <div ticket-stub class="ticket__stub">
          @if (waiting(); as waiting) {
            @if (waiting.state === 'late') {
              <div class="flex items-center gap-3 text-hibiscus">
                <tal-icon name="warning" [size]="28" />
                <p class="m-0">
                  <span class="block font-semibold">{{ waiting.lateBy }}</span>
                  <span class="block text-[0.8125rem]">You can still accept it</span>
                </p>
              </div>
            } @else {
              <p class="m-0 flex justify-between gap-3 font-semibold" [class.text-hibiscus]="waiting.state === 'urgent'">
                <span>{{ waiting.state === 'urgent' ? 'Answer now' : 'Time to answer' }}</span>
                <tal-fixed-number [value]="waiting.clock" />
              </p>
              <div class="ticket__time" aria-hidden="true">
                <div
                  class="ticket__time-left"
                  [class.ticket__time-left--urgent]="waiting.state === 'urgent'"
                  [style.inline-size.%]="waiting.percentLeft"
                ></div>
              </div>
            }
          } @else {
            <div class="flex items-center gap-3">
              <span class="ticket__agent" [class.ticket__agent--here]="agent().initial" aria-hidden="true">
                @if (agent().initial; as initial) {
                  {{ initial }}
                } @else {
                  <tal-icon name="scooter" />
                }
              </span>
              <p class="m-0 min-w-0 wrap-anywhere">
                <span class="block font-semibold">{{ agent().words }}</span>
                @if (agent().detail; as detail) {
                  <span class="block text-[0.8125rem] text-muted-ink">{{ detail }}</span>
                }
              </p>
            </div>
          }
          @if (failed()) {
            <p class="m-0 mt-3 flex items-center gap-2 text-[0.8125rem] font-semibold text-hibiscus" role="alert">
              <tal-icon name="warning" [size]="20" />
              <span>That didn’t go through. Try again.</span>
            </p>
          }
          @if (next(); as next) {
            <div class="mt-3 flex gap-2.5">
              <tal-button
                class="tal-button--fluid min-w-0 flex-1"
                size="lg"
                [variant]="filled() ? 'primary' : 'secondary'"
                [busy]="busy()"
                [disabled]="off()"
                (pressed)="step.emit(next.step)"
              >
                {{ next.label }}
              </tal-button>
              @if (waiting()) {
                <tal-button size="lg" variant="secondary" [disabled]="off() || busy()" (pressed)="refusal.emit('reject')">Can’t</tal-button>
              }
            </div>
          }
        </div>
      </tal-ticket>
    </article>

    <ng-template #more>
      <div cdkMenu class="menu">
        @if (order().fulfillmentStatus === 'Accepted') {
          <button cdkMenuItem type="button" class="menu__item" (cdkMenuItemTriggered)="step.emit('ready')">
            <tal-icon name="tick" />
            <span>
              <span class="block font-semibold">It’s ready now</span>
              <span class="block text-[0.8125rem] text-muted-ink">Nothing to cook</span>
            </span>
          </button>
        }
        <button cdkMenuItem type="button" class="menu__item text-hibiscus" (cdkMenuItemTriggered)="refusal.emit('cancel')">
          <tal-icon name="cross" />
          <span class="font-semibold">Cancel this order</span>
        </button>
      </div>
    </ng-template>
  `,
  styles: `
    .ticket {
      position: relative;
    }

    /*
     * The line of "Show" (board 46): 5px wide and 4px away. It is always there, so it can fade, and it lies over the shadow
     * of the next ticket. The stylesheet of the app ends the fade at once for a person who wants less motion.
     */
    .ticket::after {
      content: '';
      position: absolute;
      z-index: 1;
      inset: -9px;
      border: 5px solid var(--color-aubergine);
      border-radius: calc(var(--radius-tal-lg) + 9px);
      opacity: 0;
      pointer-events: none;
      transition: opacity 400ms;
    }

    .ticket[data-urgent='true']::after {
      border-color: var(--color-hibiscus);
    }

    .ticket[data-pointed='true']::after {
      opacity: 1;
      transition: none;
    }

    .ticket__more {
      display: grid;
      flex: none;
      inline-size: var(--tal-touch-target);
      block-size: var(--tal-touch-target);
      margin-inline-end: -0.25rem;
      place-items: center;
      border-radius: var(--radius-tal-md);
      background: var(--color-soft);
      cursor: pointer;
    }

    .ticket__more:disabled {
      cursor: not-allowed;
    }

    .ticket__dishes {
      display: grid;
      gap: 0.5rem;
      margin-block: 0.75rem;
      font-size: 1.125rem;
    }

    .ticket__time {
      block-size: 0.625rem;
      margin-block-start: 0.5rem;
      overflow: hidden;
      border: 1px solid var(--color-line);
      border-radius: 9999px;
      background: var(--color-soft);
    }

    .ticket__time-left {
      block-size: 100%;
      border-radius: 9999px;
      background: var(--color-plate-off);
    }

    .ticket__time-left--urgent {
      background: var(--color-hibiscus);
    }

    .ticket__agent {
      display: grid;
      flex: none;
      inline-size: 2.75rem;
      block-size: 2.75rem;
      place-items: center;
      border-radius: 9999px;
      background: var(--color-soft);
      color: var(--color-muted-ink);
      font-weight: 700;
    }

    .ticket__agent--here {
      background: var(--color-nile);
      color: var(--color-canvas);
    }

    /* Old data (board 34): grey, but dark enough to cook from. */
    .ticket--off {
      color: var(--color-muted-ink);
    }

    /* Not the whole ticket: its notches keep the colour of the column. */
    .ticket--off :is(.ticket__ring, .ticket__stub) {
      filter: grayscale(1);
    }

    .menu {
      min-inline-size: 15rem;
      border-radius: var(--radius-tal-lg);
      background: var(--color-canvas);
      box-shadow: var(--shadow-tal-lg);
      padding: 0.5rem;
    }

    .menu__item {
      display: flex;
      inline-size: 100%;
      min-block-size: var(--tal-touch-target);
      align-items: center;
      gap: 0.875rem;
      border-radius: var(--radius-tal-md);
      padding: 0.5rem 0.875rem;
      text-align: start;
      cursor: pointer;
    }

    .menu__item + .menu__item {
      border-block-start: 1px solid var(--color-line);
      border-start-start-radius: 0;
      border-start-end-radius: 0;
    }

    .menu__item:hover {
      background: var(--color-soft);
    }
  `,
})
export class OrderTicketComponent {
  readonly order = input.required<OwnerActiveOrderResponse>();
  /** The time of the device, in milliseconds. */
  readonly now = input.required<number>();
  /** Fills the button of the step. One ticket of the kitchen has it (specs/009 D17). */
  readonly filled = input(false, { transform: booleanAttribute });
  readonly busy = input(false, { transform: booleanAttribute });
  /** The last step failed. */
  readonly failed = input(false, { transform: booleanAttribute });
  /** The board is old, so nothing can be pressed (specs/009 D31). */
  readonly off = input(false, { transform: booleanAttribute });
  /** "Show" on the order bar points at it (board 46). */
  readonly pointed = input(false, { transform: booleanAttribute });

  readonly step = output<OrderStep>();
  /** The kitchen wants to reject or cancel it, and still has to say why. */
  readonly refusal = output<RefusalStep>();

  /** Under the dots, or over them at the end of the page, and never over the next column. */
  protected readonly menuPosition: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 },
  ];

  protected readonly headingId = computed(() => `order-${this.order().id}`);
  protected readonly placedAt = computed(() => formatDateTime(this.order().placedAt, 'en-US', { timeStyle: 'short' }));
  protected readonly waiting = computed(() =>
    this.order().fulfillmentStatus === 'AwaitingRestaurant' ? waitingTime(this.order(), this.now()) : null,
  );
  /** The last three minutes, and after the deadline. */
  protected readonly urgent = computed(() => isUrgent(this.waiting()));
  protected readonly agent = computed(() => agentProgress(this.order()));

  protected readonly ring = computed<Ring>(() => {
    switch (this.order().fulfillmentStatus) {
      case 'Accepted':
        return { filled: 1, state: 'active', label: 'Accepted' };
      case 'Preparing':
        return { filled: 2, state: 'active', label: 'Cooking' };
      case 'ReadyForPickup':
        return { filled: 2, state: 'ready', label: 'Ready' };
      default:
        return this.waiting()?.state === 'late'
          ? { filled: 0, state: 'stuck', label: null }
          : { filled: 0, state: 'active', label: 'Waiting for your answer' };
    }
  });

  protected readonly next = computed<NextStep | null>(() => {
    switch (this.order().fulfillmentStatus) {
      case 'AwaitingRestaurant':
        return { step: 'accept', label: 'Accept' };
      case 'Accepted':
        return { step: 'start-cooking', label: 'Start cooking' };
      case 'Preparing':
        return { step: 'ready', label: 'Food is ready' };
      default:
        return null;
    }
  });
}
