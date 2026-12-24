import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthStore, safeReturnUrl } from '@talabat/core-auth';
import { ButtonComponent } from '@talabat/shared-ui';

import { CUSTOMER_AUTH_OPTIONS } from '../../../core/auth/customer-auth-options';
import { adviceFor } from '../../../core/errors/error-advice';
import { ProfileStore } from '../../../core/profile/profile.store';
import { SignOutButtonComponent } from '../../../ui/sign-out-button.component';
import { SignedOutComponent } from '../../../ui/signed-out.component';

/** Where the guards lead when nobody can say whether this account has a profile. */
@Component({
  selector: 'tal-profile-unavailable-page',
  imports: [ButtonComponent, RouterLink, SignOutButtonComponent, SignedOutComponent],
  template: `
    <div class="mx-auto w-full max-w-lg">
      @if (signedIn()) {
        <svg
          class="mb-3 size-12 text-hibiscus"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M12 4 21 20H3zM12 10v4.5M12 17v.3"></path>
        </svg>
        <h1 class="tal-display m-0 text-[2.125rem]">We couldn’t open your account</h1>
        <p class="mt-2 mb-0 text-muted-ink">{{ advice() }}</p>
        <div role="alert">
          @if (stillNothing()) {
            <p class="mt-4 mb-0 rounded-tal-md bg-hibiscus-tint px-4 py-3 text-hibiscus">Still nothing.</p>
          }
        </div>
        <tal-button class="tal-button--fluid mt-5" size="lg" [busy]="trying()" (pressed)="retry()">Try again</tal-button>
        <tal-button class="tal-button--fluid mt-2" size="lg" variant="ghost" routerLink="/restaurants">See who’s open</tal-button>
        <div class="mt-8 border-t border-line pt-3">
          <tal-sign-out-button />
        </div>
      } @else {
        <tal-signed-out />
      }
    </div>
  `,
})
export class ProfileUnavailablePage {
  private readonly store = inject(ProfileStore);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  protected readonly signedIn = inject(AuthStore).isAuthenticated;
  protected readonly trying = signal(false);
  protected readonly stillNothing = signal(false);
  protected readonly advice = signal(adviceFor(this.store.error()));

  protected async retry(): Promise<void> {
    if (this.trying()) return;
    this.trying.set(true);
    this.stillNothing.set(false);
    try {
      const result = await this.store.retry();
      const returnUrl = safeReturnUrl(this.route.snapshot.queryParams['returnUrl'], CUSTOMER_AUTH_OPTIONS.fallbackUrl);
      if (result.kind === 'loaded') {
        await this.router.navigateByUrl(returnUrl, { replaceUrl: true });
      } else if (result.kind === 'missing') {
        await this.router.navigate(['/onboarding'], { queryParams: { returnUrl }, replaceUrl: true });
      } else {
        this.advice.set(adviceFor(result.error));
        this.stillNothing.set(true);
      }
    } finally {
      this.trying.set(false);
    }
  }
}
