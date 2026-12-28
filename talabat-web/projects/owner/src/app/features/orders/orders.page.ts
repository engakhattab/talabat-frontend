import { Component, computed, inject } from '@angular/core';
import { PlateComponent } from '@talabat/shared-ui';

import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { StatePanelComponent } from '../../ui/state-panel.component';

/**
 * The orders page. Its board comes with ticket T3; until then it shows only what the kitchen itself decides: an unlisted
 * kitchen gets no orders and says so (board 34). The kitchen's name is the printed title, so the heading is hidden.
 */
@Component({
  selector: 'tal-orders-page',
  imports: [PlateComponent, StatePanelComponent],
  template: `
    <h1 class="sr-only">Orders</h1>
    @if (unlisted()) {
      <tal-state-panel heading="Not on the market yet" detail="You can prepare your menu and hours now.">
        <tal-plate panel-picture [open]="false" label="Not on the market yet" labelHidden [size]="72" aria-hidden="true" />
      </tal-state-panel>
    }
  `,
})
export class OrdersPage {
  private readonly kitchens = inject(KitchenStore);
  protected readonly unlisted = computed(() => this.kitchens.chosen()?.isListed === false);
}
