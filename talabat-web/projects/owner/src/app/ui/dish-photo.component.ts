import { Component, booleanAttribute, computed, inject, input, linkedSignal } from '@angular/core';

import { OWNER_URLS } from '../core/config/owner-urls';

/**
 * The photo of a dish (boards 32, 38 and 39), grey while the dish is off. The size and the corners are the page's. What
 * stands between the tags shows when the dish has no photo. A photo that didn't load leaves a quiet block, because the
 * dish does have one.
 */
@Component({
  selector: 'tal-dish-photo',
  host: { class: 'grid shrink-0 place-items-center overflow-hidden bg-soft text-center text-muted-ink leading-tight' },
  template: `
    @if (shown(); as url) {
      <img
        alt=""
        class="size-full min-h-0 object-cover"
        [class.grayscale]="off()"
        [class.opacity-50]="off()"
        [src]="url"
        loading="lazy"
        decoding="async"
        (error)="shown.set(null)"
      />
    } @else if (url() === null) {
      <span><ng-content /></span>
    }
  `,
})
export class DishPhotoComponent {
  private readonly photosBaseUrl = inject(OWNER_URLS).photosBaseUrl;

  /** As the API sends it: a path of the Customer API, which serves the files. */
  readonly url = input.required<string | null>();
  readonly off = input(false, { transform: booleanAttribute });

  private readonly address = computed(() => {
    const url = this.url();
    return url === null ? null : new URL(url, this.photosBaseUrl).href;
  });
  /** Null when there is no photo, or it did not load. */
  protected readonly shown = linkedSignal(() => this.address());
}
