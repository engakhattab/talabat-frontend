import { Component, booleanAttribute, input, linkedSignal, output } from '@angular/core';
import { MenuProductDto } from '@talabat/api-customer';
import { MoneyPipe } from '@talabat/shared-util';

import { CartEntryRequest } from '../../../core/cart-entry/cart-entry-request';
import { QuantityStepperComponent } from '../../../ui/quantity-stepper.component';

/**
 * One dish of a menu: a line on a phone, a card on a wide screen (boards 60 and 65). The counter sits on the lower edge
 * of the photo. A dish that ran out keeps its place, grey and in words, without a button (D31).
 */
@Component({
  selector: 'tal-menu-product-card',
  imports: [MoneyPipe, QuantityStepperComponent],
  host: { class: 'block h-full' },
  template: `
    @let dish = product();
    <article
      class="flex h-full items-start gap-3 border-b border-line py-3.5 md:rounded-tal-lg md:border-0 md:p-4 md:shadow-tal-sm"
    >
      <div class="min-w-0 flex-1 break-words" [class.text-muted-ink]="!dish.isAvailable">
        <h3 class="text-[1.0625rem] font-semibold">{{ dish.name }}</h3>
        <p class="mt-1 mb-2 line-clamp-3 text-[0.8125rem] text-muted-ink">{{ dish.description }}</p>
        <p class="font-bold">{{ dish.price | talMoney }}</p>
        @if (!dish.isAvailable && quantity() > 0) {
          <p class="mt-1 text-[0.8125rem] font-semibold">{{ quantity() }} on your tray</p>
        }
      </div>
      <div class="relative h-26 w-28 flex-none">
        <div class="h-21 overflow-hidden rounded-tal-lg">
          @if (imageUrl(); as url) {
            <img
              alt=""
              [src]="url"
              class="size-full object-cover"
              [class]="dish.isAvailable ? '' : 'opacity-50 grayscale'"
              decoding="async"
              [attr.loading]="eager() ? 'eager' : 'lazy'"
              (error)="imageUrl.set(null)"
            />
          } @else {
            <div aria-hidden="true" class="size-full bg-soft" data-image-placeholder></div>
          }
        </div>
        <div class="absolute inset-x-0 bottom-0 grid place-items-center" data-add-to-cart>
          @if (dish.isAvailable) {
            <tal-quantity-stepper
              [name]="dish.name"
              [quantity]="quantity()"
              [canAdd]="orderable()"
              (add)="cartEntry.emit({ restaurantId: restaurantId(), productId: dish.id })"
              (remove)="takeOff.emit()"
            />
          } @else {
            <span class="rounded-tal-xs bg-soft px-2.5 py-1 text-[0.8125rem] font-semibold text-muted-ink ring-3 ring-canvas">
              Ran out
            </span>
          }
        </div>
      </div>
    </article>
  `,
})
export class MenuProductCardComponent {
  readonly product = input.required<MenuProductDto>();
  readonly restaurantId = input.required<number>();
  /** How many of this dish are on the tray, from the API's cart. */
  readonly quantity = input(0);
  /** Whether the kitchen takes orders now. */
  readonly orderable = input(true, { transform: booleanAttribute });
  readonly eager = input(false, { transform: booleanAttribute });

  /** One of this dish, please. */
  readonly cartEntry = output<CartEntryRequest>();
  /** One less of this dish. */
  readonly takeOff = output<void>();

  /** The photo to show, or `null` when the dish has none or it did not load. */
  protected readonly imageUrl = linkedSignal(() => this.product().imageUrl);
}
