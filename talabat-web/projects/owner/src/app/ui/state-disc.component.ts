import { Component, input } from '@angular/core';

import { IconComponent, IconName } from './icon.component';

/** What the picture says: something needs a person, something is done, or nothing is wrong. */
type DiscTone = 'attention' | 'done' | 'quiet';

/** The picture of a message on board 45: a line icon in a coloured disc. The words beside it say the same. */
@Component({
  selector: 'tal-state-disc',
  imports: [IconComponent],
  host: { class: 'tal-owner-disc', '[class]': '"tal-owner-disc--" + tone()' },
  template: `<tal-icon [name]="icon()" [size]="42" />`,
})
export class StateDiscComponent {
  readonly icon = input.required<IconName>();
  readonly tone = input<DiscTone>('attention');
}
