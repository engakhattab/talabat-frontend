import { Component, booleanAttribute, computed, input, output, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MenuProductDto } from '@talabat/api-customer';
import { ButtonComponent } from '@talabat/shared-ui';

export interface CartEntryRequest {
  readonly restaurantId: number;
  readonly productId: number;
}

@Component({
  selector: 'tal-menu-product-card',
  imports: [ButtonComponent, DecimalPipe],
  template: `
    <article class="flex flex-col rounded-tal-md border border-line bg-white p-4 shadow-tal-sm">
      <div class="flex items-start justify-between gap-4">
        <div class="min-w-0 flex-1">
          <h3 class="text-[1.125rem] leading-6 font-semibold text-ink">{{ product().name }}</h3>
          <p class="mt-1 line-clamp-2 text-sm leading-5 text-muted-ink">{{ product().description }}</p>
          <p class="mt-2 text-base font-bold text-ink">
            {{ product().price.amount | number:'1.2-2' }}
            @if (product().price.currency) {
              <span class="ms-1 text-sm font-medium text-muted-ink">{{ product().price.currency }}</span>
            }
          </p>
        </div>
        <div class="h-20 w-20 flex-shrink-0 overflow-hidden rounded-tal-md bg-sand">
          @if (hasUsableImage()) {
            <img
              alt=""
              [src]="product().imageUrl"
              class="h-full w-full object-cover"
              decoding="async"
              loading="lazy"
              (error)="onImageError()"
            />
          } @else {
            <div aria-hidden="true" class="h-full w-full bg-sand" data-image-placeholder></div>
          }
        </div>
      </div>
      <div class="mt-4" data-add-to-cart>
        @if (product().isAvailable) {
          <tal-button
            class="tal-button--fluid"
            size="lg"
            [busy]="busy()"
            (click)="onAddToCart()"
          >
            {{ busy() ? 'Adding to cart' : 'Add to cart' }}
          </tal-button>
          @if (justAdded()) {
            <p class="mt-2 text-center text-sm font-medium text-open" role="status">
              Added to your cart
            </p>
          }
        } @else {
          <tal-button class="tal-button--fluid" size="lg" variant="secondary" disabled>
            Unavailable
          </tal-button>
        }
      </div>
    </article>
  `,
})
export class MenuProductCardComponent {
  readonly product = input.required<MenuProductDto>();
  readonly restaurantId = input.required<number>();
  readonly busy = input(false, { transform: booleanAttribute });
  readonly justAdded = input(false, { transform: booleanAttribute });

  readonly cartEntry = output<CartEntryRequest>();

  private readonly imageFailed = signal(false);

  protected readonly hasUsableImage = computed(
    () => this.product().imageUrl !== null && !this.imageFailed(),
  );

  protected onImageError(): void {
    this.imageFailed.set(true);
  }

  protected onAddToCart(): void {
    this.cartEntry.emit({
      restaurantId: this.restaurantId(),
      productId: this.product().id,
    });
  }
}
