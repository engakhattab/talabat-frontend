import { Component, computed, input, output } from '@angular/core';
import { OwnedRestaurantResponse } from '@talabat/api-owner';
import { PlateComponent } from '@talabat/shared-ui';

import { IconComponent } from './icon.component';
import { kitchenState } from './kitchen-state';

/** The owner's kitchens, one button each (boards 34 and 38). Buttons, not radios: an arrow key must not choose one. */
@Component({
  selector: 'tal-kitchen-list',
  imports: [IconComponent, PlateComponent],
  template: `
    <ul class="flex flex-col gap-3">
      @for (item of items(); track item.id) {
        <li>
          <button
            type="button"
            class="tal-owner-kitchen"
            [attr.aria-pressed]="item.id === chosenId()"
            (click)="chosen.emit(item.id)"
          >
            <tal-plate [open]="item.state.open" [label]="item.state.words" labelHidden [size]="40" aria-hidden="true" />
            <span class="min-w-0 flex-1 text-start">
              <span class="block font-semibold wrap-anywhere">{{ item.name }}</span>
              <span class="block text-sm text-muted-ink">{{ item.state.words }}</span>
            </span>
            @if (item.id === chosenId()) {
              <tal-icon name="tick" />
            }
          </button>
        </li>
      }
    </ul>
  `,
})
export class KitchenListComponent {
  readonly kitchens = input.required<readonly OwnedRestaurantResponse[]>();
  readonly chosenId = input<number | null>(null);

  /** The id of the kitchen that was pressed. */
  readonly chosen = output<number>();

  protected readonly items = computed(() =>
    this.kitchens().map((kitchen) => ({ id: kitchen.id, name: kitchen.name, state: kitchenState(kitchen) })),
  );
}
