import { Component, input } from '@angular/core';

/**
 * One quiet message in the middle of the page (boards 34 and 45): a picture in `[panel-picture]`, a heading, a sentence, and
 * below them what the person can do. `level` is 1 when the message is the whole page.
 */
@Component({
  selector: 'tal-state-panel',
  host: { class: 'tal-owner-state' },
  template: `
    <ng-content select="[panel-picture]" />
    @if (level() === 1) {
      <h1 class="tal-display m-0 text-[2.125rem]">{{ heading() }}</h1>
    } @else {
      <h2 class="tal-display m-0 text-2xl">{{ heading() }}</h2>
    }
    @if (detail(); as detail) {
      <p class="m-0 text-muted-ink">{{ detail }}</p>
    }
    <ng-content />
  `,
})
export class StatePanelComponent {
  readonly heading = input.required<string>();
  readonly detail = input<string>();
  readonly level = input<1 | 2>(2);
}
