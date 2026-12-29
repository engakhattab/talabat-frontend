import { Component, inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { IconComponent } from '../../ui/icon.component';
import { StatePanelComponent } from '../../ui/state-panel.component';

/** "Signed in, but no kitchen" (board 34, specs/009 D8). There is no retry: only the control room can change it. */
@Component({
  selector: 'tal-no-kitchen-page',
  imports: [ButtonComponent, IconComponent, StatePanelComponent],
  template: `
    <tal-state-panel heading="No kitchen on this account" detail="Ask the control room to connect yours." [level]="1">
      <tal-icon panel-picture name="store" [size]="56" />
      <tal-button class="tal-button--fluid mt-2" size="lg" [busy]="auth.busy()" (pressed)="signOut()">Sign out</tal-button>
    </tal-state-panel>
  `,
})
export class NoKitchenPage {
  protected readonly auth = inject(AuthStore);

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
