import { Component, computed, input } from '@angular/core';
import { CustomerOrderStatus } from '@talabat/api-customer';
import { formatDateTime } from '@talabat/shared-util';

import { ORDER_STATUS_COPY } from '../copy/order-status-copy';
import { orderReasonCopy } from '../copy/order-reason-copy';

type StepState = 'done' | 'current' | 'pending' | 'failed';

interface TimelineStep {
  readonly label: string;
  readonly state: StepState;
  /** The order is at this step (aria-current), even when the step is done (Delivered). */
  readonly current: boolean;
  readonly showPlacedAt: boolean;
  readonly showAgent: boolean;
  readonly reason: string | null;
}

const NORMAL_PATH: readonly CustomerOrderStatus[] = [
  CustomerOrderStatus.Placed,
  CustomerOrderStatus.Accepted,
  CustomerOrderStatus.Preparing,
  CustomerOrderStatus.ReadyForPickup,
  CustomerOrderStatus.OnTheWay,
  CustomerOrderStatus.Delivered,
];

/**
 * Vertical status stepper (spec D14). The contract carries only the current *Customer Order Status*,
 * so this is a position on the path, not an event log: no timestamps except `placedAt` on Placed.
 * `DeliveryFailed` shows the path up to On the way, then a failure marker with the reason.
 * The page never renders it for `Rejected` / `Cancelled`.
 */
@Component({
  selector: 'tal-order-timeline',
  template: `
    <ol data-testid="order-stepper" class="tal-stepper m-0 list-none p-0">
      @for (step of steps(); track step.label) {
        <li
          class="tal-stepper__step"
          [attr.data-state]="step.state"
          [attr.aria-current]="step.current ? 'step' : null"
        >
          <span class="tal-stepper__marker" aria-hidden="true">
            @if (step.state === 'done') {
              ✓
            } @else if (step.state === 'failed') {
              !
            }
          </span>
          <div class="min-w-0 pb-4">
            <p class="m-0 text-sm font-semibold">
              <span data-testid="step-label">{{ step.label }}</span>
              @if (step.state === 'done') {
                <span class="tal-visually-hidden">(done)</span>
              }
            </p>
            @if (step.showPlacedAt) {
              <time class="text-xs text-muted-ink" [attr.datetime]="placedAt()">{{ placedAtText() }}</time>
            }
            @if (step.showAgent) {
              <p class="m-0 mt-0.5 text-xs text-muted-ink">Delivery Agent assigned</p>
            }
            @if (step.reason) {
              <p data-testid="order-reason" class="m-0 mt-0.5 text-sm text-clay-ink">{{ step.reason }}</p>
            }
          </div>
        </li>
      }
    </ol>
  `,
})
export class OrderTimelineComponent {
  readonly status = input.required<CustomerOrderStatus>();
  readonly placedAt = input.required<string>();
  readonly deliveryAgentAssigned = input(false);
  readonly reasonCode = input<string | null>(null);

  protected readonly placedAtText = computed(() => formatDateTime(this.placedAt()));

  protected readonly steps = computed<readonly TimelineStep[]>(() => {
    const status = this.status();
    const failed = status === CustomerOrderStatus.DeliveryFailed;
    const path = failed ? NORMAL_PATH.slice(0, -1) : NORMAL_PATH;
    const currentIndex = failed ? path.length : (ORDER_STATUS_COPY[status].pathIndex ?? 0);

    // Delivered is terminal (design G16): its own step is done too, and no agent line is shown.
    const delivered = status === CustomerOrderStatus.Delivered;

    const steps: TimelineStep[] = path.map((step, index) => {
      const state: StepState =
        index < currentIndex || (delivered && index === currentIndex)
          ? 'done'
          : index === currentIndex
            ? 'current'
            : 'pending';
      return {
        label: ORDER_STATUS_COPY[step].label,
        state,
        current: index === currentIndex,
        showPlacedAt: step === CustomerOrderStatus.Placed,
        showAgent: state === 'current' && this.deliveryAgentAssigned(),
        reason: null,
      };
    });

    if (failed) {
      steps.push({
        label: ORDER_STATUS_COPY[status].label,
        state: 'failed',
        current: true,
        showPlacedAt: false,
        showAgent: false,
        reason: orderReasonCopy(this.reasonCode()),
      });
    }
    return steps;
  });
}
