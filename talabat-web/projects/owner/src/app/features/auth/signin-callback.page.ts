import { Component, inject, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { OWNER_AUTH_OPTIONS } from '../../core/auth/owner-auth-options';
import { BusyPanelComponent } from '../../ui/busy-panel.component';
import { StateDiscComponent } from '../../ui/state-disc.component';
import { StatePanelComponent } from '../../ui/state-panel.component';

/**
 * Identity redirects here after sign-in (code + PKCE). The route has no guard: a guard here would start another
 * sign-in before this one finished. A failed callback waits for the person to start again, so it can never loop.
 */
@Component({
  selector: 'tal-signin-callback-page',
  imports: [BusyPanelComponent, ButtonComponent, StateDiscComponent, StatePanelComponent],
  template: `
    <div aria-live="polite">
      @if (failed()) {
        <tal-state-panel heading="Sign-in didn’t finish" detail="You aren’t signed in yet. Start again." [level]="1">
          <tal-state-disc panel-picture icon="warning" />
          <tal-button class="tal-button--fluid mt-2" size="lg" [busy]="auth.busy()" (pressed)="retry()">Sign in again</tal-button>
        </tal-state-panel>
      } @else {
        <tal-busy-panel heading="Signing you in" />
      }
    </div>
  `,
})
export class SigninCallbackPage implements OnInit {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  protected readonly failed = () => this.auth.error()?.code === 'callback_failed';

  ngOnInit(): void {
    void this.processCallback();
  }

  protected retry(): void {
    void this.auth.signIn(OWNER_AUTH_OPTIONS.fallbackUrl).catch(() => undefined);
  }

  private async processCallback(): Promise<void> {
    try {
      const destination = await this.auth.completeSignInCallback(window.location.href);
      this.clearCallbackParameters();
      await this.router.navigateByUrl(destination, { replaceUrl: true });
    } catch {
      this.clearCallbackParameters();
    }
  }

  private clearCallbackParameters(): void {
    window.history.replaceState(null, '', '/signin-callback');
  }
}
