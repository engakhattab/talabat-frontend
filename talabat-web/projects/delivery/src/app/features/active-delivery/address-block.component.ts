import { Component, computed, input } from '@angular/core';

import { IconComponent } from '../../ui/icon.component';
import { mapLink } from '../../ui/map-link';

/** Where to go, in the largest type of the screen, and the button that opens it in Google Maps. */
@Component({
  selector: 'tal-address-block',
  imports: [IconComponent],
  template: `
    <!-- An address keeps its own direction: "14, 26 July Street" must not turn into "July Street 26, 14". -->
    <p class="tal-ops-big"><bdi>{{ building() }}, {{ street() }}</bdi></p>
    <p class="mb-4 mt-2 text-xl"><bdi>{{ place() }}</bdi></p>
    <a class="tal-button tal-button--secondary w-full" [href]="href()" target="_blank" rel="noopener noreferrer">
      <tal-icon name="map" [size]="22" />Open the map<span class="sr-only"> in a new tab</span>
    </a>
  `,
})
export class AddressBlockComponent {
  readonly street = input.required<string>();
  readonly building = input.required<string>();
  readonly city = input.required<string>();
  readonly floor = input.required<string | null>();

  protected readonly place = computed(() => {
    const floor = this.floor()?.trim();
    return floor ? `Floor ${floor}, ${this.city()}` : this.city();
  });
  protected readonly href = computed(() =>
    mapLink({ street: this.street(), building: this.building(), city: this.city() }),
  );
}
