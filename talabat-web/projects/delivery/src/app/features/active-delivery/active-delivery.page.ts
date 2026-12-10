import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveDeliveryResponse, DeliveriesApiService } from '@talabat/api-delivery';
import { ButtonComponent, ErrorStateComponent, SpinnerComponent, StatusChipComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { DeliveryErrorCode, isDeliveryError } from '../../core/errors/delivery-error';
import { KITCHEN_STATUS_COPY } from '../../ui/kitchen-status-copy';
import { DELIVERY_STATUS_COPY } from './delivery-status-copy';

/** Where the last read of the active delivery stands; `none` is the 404 "no active delivery" answer. */
type ActiveLoadState = 'loading' | 'failed' | 'none' | 'loaded';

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
 */
@Component({
  selector: 'tal-active-delivery-page',
  imports: [ButtonComponent, ErrorStateComponent, RouterLink, SpinnerComponent, StatusChipComponent],
  template: `
    <h1 class="tal-ops-page-title">Active delivery</h1>
    <section data-testid="active-delivery">
      @if (delivery(); as current) {
        <h2 class="mb-2 text-lg font-semibold">
          <tal-status-chip [label]="statusText()" tone="neutral" />
        </h2>
        @if (step(); as next) {
          <div class="mb-4" data-testid="primary-action">
            <tal-button class="w-full" size="lg" [disabled]="!next.enabled">{{ next.label }}</tal-button>
            @if (!next.enabled) {
              <p class="mt-2 font-semibold text-clay-ink" data-testid="kitchen-status">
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
            <tal-button class="w-full" variant="secondary">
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
  `,
})
export class ActiveDeliveryPage {
  private readonly deliveriesApi = inject(DeliveriesApiService);
  private loading = false;

  protected readonly delivery = signal<ActiveDeliveryResponse | null>(null);
  protected readonly loadState = signal<ActiveLoadState>('loading');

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

  /** Reads the active delivery; one read at a time. */
  protected async load(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    try {
      this.loadState.set(this.delivery() === null ? 'loading' : this.loadState());
      const current = await firstValueFrom(this.deliveriesApi.getActiveDelivery());
      this.delivery.set(current);
      this.loadState.set('loaded');
    } catch (error) {
      if (isDeliveryError(error) && error.code === DeliveryErrorCode.DeliveryNotFound) {
        this.delivery.set(null);
        this.loadState.set('none');
      } else {
        this.loadState.set('failed');
      }
    } finally {
      this.loading = false;
    }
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

/** "16 Maarouf Street, Building 4, Floor 1, Cairo"; a missing floor is left out. */
function addressLine(street: string, building: string, floor: string | null, city: string): string {
  return [street, `Building ${building}`, floor ? `Floor ${floor}` : null, city]
    .filter((part): part is string => part !== null)
    .join(', ');
}
