import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RestaurantSummaryDto } from '@talabat/api-customer';
import { CardComponent, StatusChipComponent } from '@talabat/shared-ui';

@Component({
  selector: 'tal-restaurant-card',
  imports: [CardComponent, RouterLink, StatusChipComponent],
  template: `
    <a
      [routerLink]="['/restaurants', restaurant().id]"
      class="block text-inherit no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 rounded-tal-md"
      (click)="select.emit(restaurant().id)"
    >
      <tal-card elevated class="h-full transition-shadow hover:shadow-tal-md">
        <div card-media class="relative h-40 overflow-hidden bg-sand">
          @if (hasUsableImage()) {
            <img
              alt=""
              [src]="restaurant().imageUrl"
              class="h-full w-full object-cover"
              decoding="async"
              loading="lazy"
              (error)="onImageError()"
            />
          } @else {
            <div
              [attr.aria-label]="restaurant().name + ' image unavailable'"
              class="h-full w-full bg-sand"
              data-image-placeholder
              role="img"
            ></div>
          }
        </div>
        <div class="flex items-start justify-between gap-3 p-4">
          <div class="min-w-0">
            <h2 class="font-display text-[1.125rem] leading-6 font-semibold text-ink">
              {{ restaurant().name }}
            </h2>
            <p class="mt-1 line-clamp-2 text-sm leading-5 text-muted-ink">{{ restaurant().description }}</p>
          </div>
          <tal-status-chip [label]="availabilityLabel()" [tone]="availabilityTone()" />
        </div>
      </tal-card>
    </a>
  `,
})
export class RestaurantCardComponent {
  readonly restaurant = input.required<RestaurantSummaryDto>();
  readonly select = output<number>();

  private readonly imageFailed = signal(false);

  protected readonly hasUsableImage = computed(
    () => this.restaurant().imageUrl !== null && !this.imageFailed(),
  );
  protected readonly availabilityLabel = computed(() =>
    this.restaurant().isActive ? 'Available' : 'Unavailable',
  );
  protected readonly availabilityTone = computed(() =>
    this.restaurant().isActive ? 'success' : 'neutral',
  );

  protected onImageError(): void {
    this.imageFailed.set(true);
  }
}
