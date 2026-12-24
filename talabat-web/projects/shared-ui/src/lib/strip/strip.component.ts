import { Component, input } from '@angular/core';

/**
 * The strip (DESIGN.md §5.3): one dark line of news, such as the order on its way or an undo. `[strip-start]` holds a
 * picture (a `tal-order-ring` takes its night colours here by itself) and `[strip-end]` what can be pressed.
 *
 * It has no position: the shell places it and reserves its height, so it never covers a control. Wrap it in a link to
 * make all of it one target, and in `role="status"` when it appears by itself.
 */
@Component({
  selector: 'tal-strip',
  template: `
    <div class="tal-strip tal-on-night">
      <ng-content select="[strip-start]" />
      <span class="tal-strip__words">
        <span class="tal-strip__heading">{{ heading() }}</span>
        @if (detail()) {
          <span class="tal-strip__detail">{{ detail() }}</span>
        }
      </span>
      <ng-content select="[strip-end]" />
    </div>
  `,
})
export class StripComponent {
  readonly heading = input.required<string>();
  readonly detail = input<string | null>(null);
}
