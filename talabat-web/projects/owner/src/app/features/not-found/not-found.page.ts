import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';

/** Shown for any unknown address, inside the shell, with the way back to the orders. */
@Component({
  selector: 'tal-not-found-page',
  imports: [RouterLink, StateDiscComponent, StatePanelComponent],
  template: `
    <tal-state-panel heading="Page not found" detail="This page isn’t in the kitchen app." [level]="1">
      <tal-state-disc panel-picture icon="search" tone="quiet" />
      <a class="tal-button tal-button--primary tal-button--size-lg mt-2 px-8" routerLink="/orders">Back to orders</a>
    </tal-state-panel>
  `,
})
export class NotFoundPage {}
