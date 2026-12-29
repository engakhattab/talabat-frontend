import { Component, booleanAttribute, computed, inject, input } from '@angular/core';
import { ButtonComponent, PlateComponent } from '@talabat/shared-ui';

import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { injectRefocus } from '../../core/page/inject-refocus';
import { IconComponent } from '../../ui/icon.component';
import { kitchenState } from '../../ui/kitchen-state';

/** Whether customers can order now, and the one tap that stops them or starts again (boards 33 and 38, specs/009 D27). */
@Component({
  selector: 'tal-pause-card',
  imports: [ButtonComponent, IconComponent, PlateComponent],
  template: `
    @if (state(); as state) {
      <div class="flex items-center gap-4">
        <tal-plate [open]="state.open" [label]="state.words" labelHidden [size]="56" aria-hidden="true" />
        <div class="min-w-0">
          <h2 class="tal-display m-0 text-[1.4375rem]">{{ state.heading }}</h2>
          <p class="m-0 text-[0.8125rem] text-muted-ink">{{ state.detail }}</p>
        </div>
      </div>
      @if (state.listed) {
        @if (!kitchens.paused()) {
          <p class="mb-0 mt-4 text-muted-ink">
            If you pause, customers see you as closed until you start again. Orders already on the board carry on.
          </p>
        }
        @if (kitchens.switchFailed()) {
          <p class="m-0 mt-3 flex items-center gap-2 font-semibold text-hibiscus" role="alert">
            <tal-icon name="warning" [size]="20" />
            <span>That didn’t go through. Try again.</span>
          </p>
        }
        <tal-button class="tal-button--fluid mt-4" variant="secondary" [busy]="kitchens.switching()" [disabled]="stale()" (pressed)="turn()">{{
          kitchens.paused() ? 'Start taking orders' : 'Pause orders'
        }}</tal-button>
      }
    }
  `,
})
export class PauseCardComponent {
  protected readonly kitchens = inject(KitchenStore);
  private readonly refocus = injectRefocus();

  /** The connection is lost, so nothing can be sent (specs/009 D31). */
  readonly stale = input(false, { transform: booleanAttribute });

  protected readonly state = computed(() => {
    const kitchen = this.kitchens.chosen();
    if (!kitchen) return null;
    const { open, words } = kitchenState(kitchen);
    const about = { listed: kitchen.isListed, open, words };
    if (!kitchen.isListed) return { ...about, heading: words, detail: 'You can prepare your menu and hours now.' };
    if (kitchen.isPaused) return { ...about, heading: 'You’re paused', detail: 'Customers see you as closed.' };
    return { ...about, heading: open ? 'Taking orders' : 'Closed for now', detail: words };
  });

  protected async turn(): Promise<void> {
    await this.kitchens.pause(!this.kitchens.paused());
    this.refocus('button');
  }
}
