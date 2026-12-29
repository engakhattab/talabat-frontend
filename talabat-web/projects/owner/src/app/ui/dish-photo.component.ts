import { Component, booleanAttribute, input, linkedSignal } from '@angular/core';

/** The small photo beside the name of a dish (boards 38 and 39), grey while the dish is off. Without one, a quiet block. */
@Component({
  selector: 'tal-dish-photo',
  host: { class: 'block size-14 shrink-0 overflow-hidden rounded-tal-sm bg-soft', 'aria-hidden': 'true' },
  template: `
    @if (shown(); as url) {
      <img
        alt=""
        class="size-full object-cover"
        [class.grayscale]="off()"
        [class.opacity-50]="off()"
        [src]="url"
        decoding="async"
        (error)="shown.set(null)"
      />
    }
  `,
})
export class DishPhotoComponent {
  readonly url = input.required<string | null>();
  readonly off = input(false, { transform: booleanAttribute });

  /** Null when there is no photo, or it did not load. */
  protected readonly shown = linkedSignal(() => this.url());
}
