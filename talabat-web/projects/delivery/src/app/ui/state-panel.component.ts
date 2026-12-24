import { Component, input } from '@angular/core';

import { IconComponent } from './icon.component';

/**
 * One quiet message in the middle of the screen (board 67): a picture, a heading, a sentence, and below them what the
 * agent can do. `level` is 1 when the message is the whole page.
 */
@Component({
  selector: 'tal-state-panel',
  imports: [IconComponent],
  host: { class: 'tal-ops-state' },
  template: `
    @if (icon(); as name) {
      <tal-icon [name]="name" [size]="48" />
    }
    <ng-content select="[state-picture]" />
    @if (level() === 1) {
      <h1 class="tal-ops-title">{{ heading() }}</h1>
    } @else {
      <h2 class="tal-ops-title">{{ heading() }}</h2>
    }
    @if (detail()) {
      <p class="m-0 text-muted-ink">{{ detail() }}</p>
    }
    <ng-content />
  `,
})
export class StatePanelComponent {
  readonly heading = input.required<string>();
  readonly detail = input<string | null>(null);
  readonly icon = input<ReturnType<IconComponent['name']> | null>(null);
  readonly level = input<1 | 2>(2);
}
