import { Component, DestroyRef, computed, inject } from '@angular/core';
import { ButtonComponent } from '@talabat/shared-ui';

import { KitchenStore } from '../core/kitchen/kitchen.store';
import { ActiveOrdersStore } from '../core/orders/active-orders.store';
import { injectRefocus } from '../core/page/inject-refocus';
import { FailureNoteComponent } from '../ui/failure-note.component';

/** "Pause orders" at the end of the header of the board (boards 30 and 38). The strip then has the way back. */
@Component({
  selector: 'tal-pause-button',
  imports: [ButtonComponent, FailureNoteComponent],
  template: `
    @if (offered()) {
      <div class="flex items-center gap-3">
        @if (kitchens.switchFailed()) {
          <tal-failure-note />
        }
        <tal-button variant="secondary" [busy]="kitchens.switching()" [disabled]="orders.stale()" (pressed)="pause()">Pause orders</tal-button>
      </div>
    }
  `,
})
export class PauseButtonComponent {
  protected readonly kitchens = inject(KitchenStore);
  protected readonly orders = inject(ActiveOrdersStore);
  private readonly refocus = injectRefocus();

  protected readonly offered = computed(() => this.kitchens.chosen()?.isListed === true && !this.kitchens.paused());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.kitchens.forgetFailedSwitch());
  }

  protected async pause(): Promise<void> {
    await this.kitchens.setPaused(true);
    this.refocus('button');
  }
}
