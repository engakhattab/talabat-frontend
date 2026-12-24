import { Component, booleanAttribute, computed, input } from '@angular/core';

import { OrderRingSegments } from '../order-ring/order-ring.component';

/** One bar of the stage line. Leave `time` out when nobody recorded one: the line never guesses. */
export interface StageLineStage {
  readonly label: string;
  readonly time?: string | null;
}

/**
 * The stage line (DESIGN.md §5.1): the order ring as straight bars, with a word and a time under each. The bars follow
 * the reading direction. The app chooses the words, so the second one can say "Cooking" or "Ready".
 */
@Component({
  selector: 'tal-stage-line',
  template: `
    <ol class="tal-stage-line" role="list">
      @for (stage of stages(); track $index) {
        <li [attr.aria-current]="$index === current() ? 'step' : null">
          <span
            class="tal-stage-line__bar"
            aria-hidden="true"
            [attr.data-bar]="$index < filled() ? 'filled' : 'empty'"
            [style.background]="$index < filled() ? colour() : null"
          ></span>
          <span class="tal-stage-line__label" data-stage-label>{{ stage.label }}</span>
          @if (stage.time) {
            <span class="tal-stage-line__time" data-stage-time>{{ stage.time }}</span>
          }
          @if ($index >= filled()) {
            <span class="tal-visually-hidden">{{ ended() ? ', not reached' : ', not yet' }}</span>
          }
        </li>
      }
    </ol>
  `,
})
export class StageLineComponent {
  readonly stages = input.required<readonly StageLineStage[]>();
  /** How many bars are filled, from the start. The last filled one is the current stage. */
  readonly filled = input.required<OrderRingSegments>();
  /** It stopped early: the reached bars turn grey and none is current. */
  readonly ended = input(false, { transform: booleanAttribute });

  protected readonly current = computed(() => (this.ended() ? -1 : this.filled() - 1));
  protected readonly colour = computed(() =>
    this.ended() ? 'var(--tal-ring-ended)' : `var(--tal-ring-${this.filled()})`,
  );
}
