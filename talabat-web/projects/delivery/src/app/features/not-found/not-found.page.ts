import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { StatePanelComponent } from '../../ui/state-panel.component';

/** Shown for any unknown Delivery URL, inside the shell, with the primary way back to Work. */
@Component({
  selector: 'tal-not-found-page',
  imports: [RouterLink, StatePanelComponent],
  template: `
    <div class="tal-ops-body tal-ops-body--first">
      <tal-state-panel icon="map" heading="Page not found" detail="This page isn’t in the agent app." [level]="1">
        <a class="tal-button tal-button--primary mt-2 w-full" routerLink="/queue">Back to Work</a>
      </tal-state-panel>
    </div>
  `,
})
export class NotFoundPage {}
