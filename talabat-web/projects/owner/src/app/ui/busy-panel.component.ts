import { Component, input } from '@angular/core';
import { SpinnerComponent } from '@talabat/shared-ui';

import { StatePanelComponent } from './state-panel.component';

/** The page while the app waits for an answer (board 45). The heading speaks, so the spinner is only a picture. */
@Component({
  selector: 'tal-busy-panel',
  imports: [SpinnerComponent, StatePanelComponent],
  template: `
    <div role="status">
      <tal-state-panel [heading]="heading()" [level]="1">
        <tal-spinner panel-picture class="tal-owner-spinner" aria-hidden="true" />
      </tal-state-panel>
    </div>
  `,
})
export class BusyPanelComponent {
  readonly heading = input.required<string>();
}
