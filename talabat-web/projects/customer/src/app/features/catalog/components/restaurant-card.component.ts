import { Component, booleanAttribute, computed, input, linkedSignal, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RestaurantSummaryDto } from '@talabat/api-customer';
import { PlateComponent } from '@talabat/shared-ui';

import { isClosed, openStateWords } from '../../../core/kitchen/open-state-copy';

/**
 * A kitchen in the market (board 60): a photo with the plate and the hours on its corner while it is open, and a small
 * grey row while it is closed. Both are one link to its menu, because a closed kitchen can still be read.
 */
@Component({
  selector: 'tal-restaurant-card',
  imports: [PlateComponent, RouterLink],
  template: `
    @let kitchen = restaurant();
    <a
      [routerLink]="['/restaurants', kitchen.id]"
      class="group flex text-ink no-underline"
      [class]="
        closed()
          ? 'items-center gap-3 rounded-tal-md'
          : 'h-full flex-col overflow-hidden rounded-tal-lg bg-canvas shadow-tal-sm transition-shadow hover:shadow-tal-md'
      "
      (click)="select.emit(kitchen.id)"
    >
      <div [class]="closed() ? 'h-[3.625rem] w-[4.375rem] flex-none overflow-hidden rounded-tal-md' : 'relative h-34 md:h-40'">
        @if (imageUrl(); as url) {
          <img
            alt=""
            [src]="url"
            class="size-full object-cover"
            [class]="closed() ? 'opacity-75 grayscale-75' : ''"
            decoding="async"
            [attr.loading]="eager() ? 'eager' : 'lazy'"
            (error)="imageUrl.set(null)"
          />
        } @else {
          <div
            [attr.aria-label]="kitchen.name + ' has no photo'"
            class="size-full bg-soft"
            data-image-placeholder
            role="img"
          ></div>
        }
        @if (!closed() && words(); as label) {
          <span class="absolute start-0 -bottom-px rounded-se-[1.125rem] bg-canvas ps-3.5 pe-4 pt-2 pb-0.5">
            <tal-plate open [label]="label" />
          </span>
        }
      </div>
      <div [class]="closed() ? 'min-w-0 flex-1' : 'px-3.5 pt-1.5 pb-3'">
        <h3 class="tal-display break-words" [class]="closed() ? 'text-[1.1875rem]' : 'text-[1.4375rem]'">{{ kitchen.name }}</h3>
        @if (closed()) {
          <tal-plate class="mt-1 text-muted-ink" [open]="false" [size]="18" [label]="words() ?? 'Closed'" />
        } @else {
          <p class="mt-1 line-clamp-2 text-[0.8125rem] text-muted-ink">{{ kitchen.description }}</p>
        }
      </div>
      @if (closed()) {
        <svg
          class="tal-icon-directional me-1 size-5 flex-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="m9 5 7 7-7 7"></path>
        </svg>
      }
    </a>
  `,
})
export class RestaurantCardComponent {
  readonly restaurant = input.required<RestaurantSummaryDto>();
  /** For the photos on the first screen: the browser fetches them at once. */
  readonly eager = input(false, { transform: booleanAttribute });
  readonly select = output<number>();

  protected readonly closed = computed(() => isClosed(this.restaurant()));
  protected readonly words = computed(() => openStateWords(this.restaurant()));
  /** The photo to show, or `null` when the kitchen has none or it did not load. */
  protected readonly imageUrl = linkedSignal(() => this.restaurant().imageUrl);
}
