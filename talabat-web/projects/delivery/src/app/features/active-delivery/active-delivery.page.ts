import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ActiveDeliveryResponse, DeliveriesApiService } from '@talabat/api-delivery';
import { ErrorStateComponent, SpinnerComponent, StatusChipComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { DeliveryErrorCode, isDeliveryError } from '../../core/errors/delivery-error';
import { DELIVERY_STATUS_COPY } from './delivery-status-copy';

/** Where the last read of the active delivery stands; `none` is the 404 "no active delivery" answer. */
type ActiveLoadState = 'loading' | 'failed' | 'none' | 'loaded';

/**
 * The active delivery screen (design D7, D15, D16, D17 and the action matrix). Every value on it comes from
 * `GET /api/agent/deliveries/active`; a 404 `DeliveryNotFound` is the "no active delivery" answer, not an error.
 */
@Component({
  selector: 'tal-active-delivery-page',
  imports: [ErrorStateComponent, RouterLink, SpinnerComponent, StatusChipComponent],
  template: `
    <h1 class="tal-ops-page-title">Active delivery</h1>
    <section data-testid="active-delivery">
      @if (delivery(); as current) {
        <h2 class="mb-2 text-lg font-semibold">
          <tal-status-chip [label]="statusText()" tone="neutral" />
        </h2>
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

/** "16 Maarouf Street, Building 4, Floor 1, Cairo"; a missing floor is left out. */
function addressLine(street: string, building: string, floor: string | null, city: string): string {
  return [street, `Building ${building}`, floor ? `Floor ${floor}` : null, city]
    .filter((part): part is string => part !== null)
    .join(', ');
}
