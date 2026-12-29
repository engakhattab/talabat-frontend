import { Component, booleanAttribute, computed, inject, input, output, signal } from '@angular/core';
import { ButtonComponent, PlateComponent } from '@talabat/shared-ui';

import { KitchenStore } from '../../core/kitchen/kitchen.store';
import { kitchenState } from '../../ui/kitchen-state';
import { StatePanelComponent } from '../../ui/state-panel.component';

interface QuietReason {
  readonly heading: string;
  readonly detail: string;
}

/** A board without orders, and why there are none (board 34): all quiet, paused, closed, or not on the market yet. */
@Component({
  selector: 'tal-quiet-board',
  imports: [ButtonComponent, PlateComponent, StatePanelComponent],
  host: { class: 'flex flex-1 flex-col', '[class.grayscale]': 'off()' },
  template: `
    @if (state(); as state) {
      <tal-state-panel [heading]="reason().heading" [detail]="reason().detail">
        <tal-plate panel-picture [open]="state.open" [label]="state.words" labelHidden [size]="72" aria-hidden="true" />
        @if (paused()) {
          @if (failed()) {
            <p class="m-0 font-semibold text-hibiscus" role="alert">That didn’t go through. Try again.</p>
          }
          <tal-button size="lg" [busy]="resuming()" [disabled]="off()" (pressed)="resume()">Start taking orders</tal-button>
        }
      </tal-state-panel>
    }
  `,
})
export class QuietBoardComponent {
  private readonly kitchens = inject(KitchenStore);

  /** The board is old, so nothing can be pressed (specs/009 D31). */
  readonly off = input(false, { transform: booleanAttribute });

  /** An attempt to take orders again has ended, and its button may have lost the focus or be gone. */
  readonly tried = output();

  protected readonly resuming = signal(false);
  protected readonly failed = signal(false);
  protected readonly state = computed(() => {
    const kitchen = this.kitchens.chosen();
    return kitchen && kitchenState(kitchen);
  });
  protected readonly paused = computed(() => {
    const kitchen = this.kitchens.chosen();
    return kitchen !== null && kitchen.isListed && kitchen.isPaused;
  });
  protected readonly reason = computed<QuietReason>(() => {
    const state = this.state();
    const words = state?.words ?? '';
    if (this.paused()) return { heading: 'You’re paused', detail: 'Customers see you as closed.' };
    if (state?.open) {
      return { heading: 'All quiet', detail: `You’re ${words.replace('Open', 'open')}. New orders ring here.` };
    }
    if (this.kitchens.chosen()?.isListed === false) {
      return { heading: words, detail: 'You can prepare your menu and hours now.' };
    }
    return { heading: words, detail: 'No new orders come in.' };
  });

  protected async resume(): Promise<void> {
    this.resuming.set(true);
    this.failed.set(false);
    try {
      await this.kitchens.resume();
    } catch {
      this.failed.set(true);
    }
    this.resuming.set(false);
    this.tried.emit();
  }
}
