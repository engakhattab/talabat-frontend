import { Component, inject, OnInit, signal } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { SignInStarter } from '../../core/auth/sign-in-starter';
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
    @if (completed()) {
      <div role="status">
        <tal-state-panel
          heading="You’re signed out"
          detail="New orders don’t ring on this device until someone signs in."
          [level]="1"
        >
          <tal-state-disc panel-picture icon="tick" tone="done" />
          <tal-button class="tal-button--fluid mt-2" size="lg" [busy]="auth.busy()" (pressed)="signIn()">Sign in</tal-button>
        </tal-state-panel>
      </div>
    } @else {
      <tal-busy-panel heading="Signing you out" />
    }
  `,
})
export class SignoutCallbackPage implements OnInit {
  protected readonly auth = inject(AuthStore);
  private readonly signIns = inject(SignInStarter);
  protected readonly completed = signal(false);

  ngOnInit(): void {
    void this.processCallback();
  }

  protected signIn(): void {
    this.signIns.start();
  }

  private async processCallback(): Promise<void> {
    await this.auth.completeSignOutCallback(window.location.href);
    window.history.replaceState(null, '', '/signout-callback');
    this.completed.set(true);
  }
}
