import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

/** The way out. It is in "You", and on the two pages an account sees when "You" cannot open. */
@Component({
  selector: 'tal-sign-out-button',
  template: `
    <button
      type="button"
      class="inline-flex min-h-12 items-center gap-3 rounded-tal-sm pe-3 font-semibold text-ink hover:underline disabled:text-muted-ink"
      [disabled]="auth.busy()"
      (click)="signOut()"
    >
      <svg
        class="tal-icon-directional size-6 flex-none"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path d="M10 4H5v16h5M9 12h11M16 8l4 4-4 4"></path>
      </svg>
      Sign out
    </button>
  `,
})
export class SignOutButtonComponent {
  protected readonly auth = inject(AuthStore);
  private readonly router = inject(Router);

  protected async signOut(): Promise<void> {
    try {
      await this.auth.signOut();
    } catch {
      // The sign-in service didn't answer, but the session in this browser is over: this page is nobody's now.
      await this.router.navigateByUrl('/restaurants', { replaceUrl: true });
    }
  }
}
