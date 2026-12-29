import { Component, input } from '@angular/core';

import { IconComponent } from './icon.component';

/** A change that didn't reach the server, or was refused, beside the button that tries again. */
@Component({
  selector: 'tal-failure-note',
  imports: [IconComponent],
  host: { class: 'flex items-center gap-2 font-semibold text-hibiscus', role: 'alert' },
  template: `
    <tal-icon name="warning" [size]="20" />
    <span>{{ words() }}</span>
  `,
})
export class FailureNoteComponent {
  readonly words = input('That didn’t go through. Try again.');
}
