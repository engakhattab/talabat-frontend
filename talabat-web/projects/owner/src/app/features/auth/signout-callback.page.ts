import { Component, inject, OnInit, signal } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { OWNER_AUTH_OPTIONS } from '../../core/auth/owner-auth-options';
import { BusyPanelComponent } from '../../ui/busy-panel.component';
import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';

/**
 * Identity redirects here after sign-out. The Owner app has no public screen to land on, and sending a signed-out
 * person to the orders would start a new sign-in at once, so the page stays here until somebody signs in again.
 */
@Component({
  selector: 'tal-signout-callback-page',
  imports: [BusyPanelComponent, ButtonComponent, StateDiscComponent, StatePanelComponent],
  template: `
    <div aria-live="polite">
      @if (completed()) {
        <tal-state-panel
          heading="You’re signed out"
          detail="New orders don’t ring on this device until someone signs in."
          [level]="1"
        >
          <tal-state-disc panel-picture icon="tick" tone="done" />
          <tal-button class="tal-button--fluid mt-2" size="lg" [busy]="auth.busy()" (pressed)="signIn()">Sign in</tal-button>
        </tal-state-panel>
      } @else {
        <tal-busy-panel heading="Signing you out" />
      }
    </div>
  `,
})
export class SignoutCallbackPage implements OnInit {
  protected readonly auth = inject(AuthStore);
  protected readonly completed = signal(false);

  ngOnInit(): void {
    void this.processCallback();
  }

  protected signIn(): void {
    void this.auth.signIn(OWNER_AUTH_OPTIONS.fallbackUrl).catch(() => undefined);
  }

  private async processCallback(): Promise<void> {
    await this.auth.completeSignOutCallback(window.location.href);
    window.history.replaceState(null, '', '/signout-callback');
    this.completed.set(true);
  }
}
