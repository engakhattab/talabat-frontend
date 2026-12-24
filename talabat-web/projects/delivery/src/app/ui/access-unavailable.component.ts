import { Component, inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { StatePanelComponent } from './state-panel.component';

/**
 * The access-unavailable view (design D23, catalogue #32): the server refused this account (403 `AccessDenied`).
 * Sign out is the only action. There is no retry, because asking again gets the same answer, and no automatic
 * sign-in, because the same account would come back. Shared by `/application` and the agent's three screens.
 */
@Component({
  selector: 'tal-access-unavailable',
  imports: [ButtonComponent, StatePanelComponent],
  host: { class: 'flex flex-1 flex-col' },
  template: `
    <tal-state-panel icon="lock" heading="Access unavailable" detail="This account can’t use the agent app. Sign out to use another one." [level]="1">
      <tal-button class="tal-button--fluid mt-2" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
    </tal-state-panel>
  `,
})
export class AccessUnavailableComponent {
  private readonly auth = inject(AuthStore);

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }
}
