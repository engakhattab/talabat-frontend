import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

/** What a page about the customer shows once the session is over, with the way back to the same page. */
@Component({
  selector: 'tal-signed-out',
  imports: [ButtonComponent],
  template: `
    <h1 class="tal-display m-0 text-[2.125rem]">You’re signed out</h1>
    <p class="mt-2 mb-5 text-muted-ink">Sign in to go on.</p>
    <tal-button size="lg" [busy]="auth.busy()" (pressed)="signIn()">Sign in</tal-button>
  `,
})
export class SignedOutComponent {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  protected signIn(): void {
    void this.auth.signIn(this.router.url).catch(() => undefined);
  }
}
