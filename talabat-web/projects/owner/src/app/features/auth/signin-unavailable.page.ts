import { Component, inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { OWNER_AUTH_OPTIONS } from '../../core/auth/owner-auth-options';
import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';

/**
 * Where `authGuard` leaves for when sign-in cannot start, usually because Identity cannot be reached (#61). The Owner
 * app has no public screen to fall back to, so this one says what happened and waits. Only the person starts another
 * attempt: a retry that fails stays here and can be pressed again.
 */
@Component({
  selector: 'tal-signin-unavailable-page',
  imports: [ButtonComponent, StateDiscComponent, StatePanelComponent],
  template: `
    <tal-state-panel heading="Sign-in isn’t available" detail="Check your connection and try again." [level]="1">
      <tal-state-disc panel-picture icon="warning" />
      <tal-button class="tal-button--fluid mt-2" size="lg" [busy]="auth.busy()" (pressed)="retry()">Try again</tal-button>
    </tal-state-panel>
  `,
})
export class SigninUnavailablePage {
  protected readonly auth = inject(AuthStore);

  protected retry(): void {
    void this.auth.signIn(OWNER_AUTH_OPTIONS.fallbackUrl).catch(() => undefined);
  }
}
