import { Component } from '@angular/core';

import { IconComponent } from './icon.component';

/** A kitchen that fell out of the app must know that it can miss orders (board 45). */
@Component({
  selector: 'tal-no-ring-note',
  imports: [IconComponent],
  host: { class: 'tal-owner-note self-stretch text-start font-semibold' },
  template: `
    <tal-icon name="bell" />
    <span>New orders don’t ring here until you’re back in</span>
  `,
})
export class NoRingNoteComponent {}
