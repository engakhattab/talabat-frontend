import { Component, computed, input } from '@angular/core';

import { CustomerOrderStatus, OrderDetailResponse } from '@talabat/api-customer';
import { OrderRingComponent } from '@talabat/shared-ui';

import { orderHeadline } from '../../../core/orders/order-headline';
import { orderStage } from '../../../core/orders/order-stage';
import { FloorTilesComponent } from '../../../ui/floor-tiles.component';
import { orderDetailCopy } from '../copy/order-detail-copy';
import { orderLook } from './order-look';
import { ScooterDrawingComponent } from './scooter-drawing.component';

/**
 * The picture of an order (boards 62 to 65): one sentence, one ring, one colour. The page's top row is projected onto
 * it. The page can put the focus on its headline.
 */
@Component({
  selector: 'tal-order-scene',
  imports: [FloorTilesComponent, OrderRingComponent, ScooterDrawingComponent],
  host: { class: 'flex flex-col' },
  template: `
    <div class="relative flex flex-1 flex-col overflow-hidden" [class]="look().surface + ' ' + look().text" [class.grayscale]="stale()">
      @if (look().tiles; as colour) {
        <tal-floor-tiles [class]="colour" />
      }
      @if (delivered()) {
        <!-- A ring so large that it is the pattern. Its lines have the colour of the page. -->
        <div
          class="pointer-events-none absolute inset-0 grid place-items-center overflow-hidden opacity-45 [--tal-ring-4:var(--color-mint-deep)] [--tal-ring-edge:var(--color-mint)]"
          aria-hidden="true"
        >
          <tal-order-ring [filled]="4" [size]="640" />
        </div>
      }
      <div class="relative flex flex-1 flex-col">
        <ng-content />
        <div class="flex flex-1 flex-col items-center px-6 pt-3.5 pb-14 text-center md:justify-center md:gap-4 md:pb-10">
          <div class="max-w-full" [class.order-last]="ended()">
            <h1 tabindex="-1" class="tal-display m-0 text-[2.125rem] text-balance break-words outline-none lg:text-[2.625rem]">
              {{ headline() }}
            </h1>
            @if (detail(); as words) {
              <p class="mx-auto mt-3 max-w-md text-[1.0625rem] break-words" data-testid="order-detail">{{ words }}</p>
            }
            @if (nothingPaid()) {
              <p class="mt-1 text-[1.0625rem] font-bold">You haven’t paid anything.</p>
            }
          </div>
          <div class="relative" [class]="ended() ? 'mb-6 md:mb-0' : 'my-auto pt-8 md:my-0 md:pt-6'" data-testid="order-ring">
            <tal-order-ring
              [filled]="stage().segments"
              [state]="stage().ring"
              [size]="ended() ? 104 : 212"
              [onPlate]="!ended()"
            />
            @if (onTheWay()) {
              <tal-scooter-drawing class="absolute -end-8 -bottom-2 w-29" />
            }
          </div>
        </div>
      </div>
    </div>
  `,
})
export class OrderSceneComponent {
  readonly order = input.required<OrderDetailResponse>();
  /** The connection is lost: the last picture stays, without its colours (specs/008, D34). */
  readonly stale = input(false);

  protected readonly headline = computed(() => orderHeadline(this.order()));
  protected readonly detail = computed(() => orderDetailCopy(this.order()));
  protected readonly stage = computed(() => orderStage(this.order()));
  protected readonly look = computed(() => orderLook(this.order().status));
  protected readonly ended = computed(() => this.stage().ring === 'ended');
  protected readonly delivered = computed(() => this.order().status === CustomerOrderStatus.Delivered);
  protected readonly onTheWay = computed(() => this.order().status === CustomerOrderStatus.OnTheWay);
  /** Not after a failed delivery: the system doesn't record cash (specs/008, D17). */
  protected readonly nothingPaid = computed(
    () => this.ended() && this.order().status !== CustomerOrderStatus.DeliveryFailed,
  );
}
