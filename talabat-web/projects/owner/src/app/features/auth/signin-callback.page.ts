import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { SignInStarter } from '../../core/auth/sign-in-starter';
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
    @if (failed()) {
      <div role="alert">
        <tal-state-panel heading="Sign-in didn’t finish" detail="You aren’t signed in yet. Start again." [level]="1">
          <tal-state-disc panel-picture icon="warning" />
          <tal-button class="tal-button--fluid mt-2" size="lg" [busy]="auth.busy()" (pressed)="retry()">Sign in again</tal-button>
        </tal-state-panel>
      </div>
    } @else {
      <tal-busy-panel heading="Signing you in" />
    }
  `,
})
export class SigninCallbackPage implements OnInit {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly signIns = inject(SignInStarter);
  /** Its own signal: the next attempt clears the error of the store, and the button must stay (it may come back). */
  protected readonly failed = signal(false);

  ngOnInit(): void {
    void this.processCallback();
  }

  protected retry(): void {
    this.signIns.start();
  }

  private async processCallback(): Promise<void> {
    try {
      const destination = await this.auth.completeSignInCallback(window.location.href);
      this.clearCallbackParameters();
      await this.router.navigateByUrl(destination, { replaceUrl: true });
    } catch {
      this.clearCallbackParameters();
      this.failed.set(true);
    }
  }

  private clearCallbackParameters(): void {
    window.history.replaceState(null, '', '/signin-callback');
  }
}
