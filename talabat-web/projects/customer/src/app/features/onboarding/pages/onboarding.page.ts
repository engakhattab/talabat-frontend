import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CustomerApiService } from '@talabat/api-customer';
import { AuthStore, safeReturnUrl } from '@talabat/core-auth';
import { ErrorStateComponent, SpinnerComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { CUSTOMER_AUTH_OPTIONS } from '../../../core/auth/customer-auth-options';
import { AppError, AppErrorCode, asAppError, isUnclear } from '../../../core/errors/app-error';
import { CartStore } from '../../../core/cart/cart.store';
import { adviceFor } from '../../../core/errors/error-advice';
import { ProfileStore } from '../../../core/profile/profile.store';
import { Person, PersonFormComponent } from '../../../ui/person-form.component';
import { SignOutButtonComponent } from '../../../ui/sign-out-button.component';
import { SignedOutComponent } from '../../../ui/signed-out.component';

/** For an account that has no customer profile yet, such as a delivery agent's. Nobody else gets here (`onboardingGuard`). */
@Component({
  selector: 'tal-onboarding-page',
  imports: [ErrorStateComponent, PersonFormComponent, SignOutButtonComponent, SignedOutComponent, SpinnerComponent],
  template: `
    <div class="mx-auto w-full max-w-lg">
      @if (!signedIn()) {
        <tal-signed-out />
      } @else if (unopened(); as error) {
        <tal-error-state title="Saved, but we couldn’t open your account" [description]="adviceFor(error)" (retry)="open()" />
      } @else {
        <h1 class="tal-display m-0 text-[2.125rem]">What should we call you?</h1>
        <p class="mt-2 mb-5 text-muted-ink">We ask this once. Then you can order.</p>
        @if (loading()) {
          <tal-spinner label="Checking your profile" />
        } @else {
          <tal-person-form submitLabel="Save and go on" [busy]="submitting()" [failure]="submitError()" (saved)="handleSubmit($event)" />
        }
      }
      @if (signedIn()) {
        <div class="mt-8 border-t border-line pt-3">
          <tal-sign-out-button />
        </div>
      }
    </div>
  `,
})
export class OnboardingPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly customerApi = inject(CustomerApiService);
  private readonly profileStore = inject(ProfileStore);

  private readonly auth = inject(AuthStore);
  private readonly cart = inject(CartStore);

  protected readonly signedIn = this.auth.isAuthenticated;
  protected readonly adviceFor = adviceFor;
  protected readonly submitting = signal(false);
  protected readonly submitError = signal<AppError | null>(null);
  /** The profile exists, but reading it failed. Creating it again would only be refused. */
  protected readonly unopened = signal<AppError | null>(null);
  /** Only the first look replaces the form. The one after saving keeps it, with what was typed. */
  protected readonly loading = computed(() => this.profileStore.state() === 'loading' && !this.submitting());

  private readonly returnUrl = computed(() =>
    safeReturnUrl(this.route.snapshot.queryParams['returnUrl'], CUSTOMER_AUTH_OPTIONS.fallbackUrl),
  );

  ngOnInit(): void {
    void this.profileStore.ensureLoaded();
  }

  protected async handleSubmit(person: Person): Promise<void> {
    if (this.submitting()) return;

    this.submitting.set(true);
    this.submitError.set(null);
    try {
      await firstValueFrom(this.customerApi.createProfile({ createProfileRequest: person }));
      await this.open();
    } catch (error: unknown) {
      const failure = asAppError(error);
      // It may be there already: from this very request, or from another tab.
      const mayExist = failure.code === AppErrorCode.ProfileAlreadyExists || isUnclear(failure);
      if (!mayExist || (await this.profileStore.refreshAfterCreation()).kind !== 'loaded') this.submitError.set(failure);
      else await this.goOn();
    } finally {
      this.submitting.set(false);
    }
  }

  /** Reads the new profile and leads back to where the customer was going. */
  protected async open(): Promise<void> {
    const result = await this.profileStore.refreshAfterCreation();
    if (result.kind === 'loaded') await this.goOn();
    else this.unopened.set(result.kind === 'error' ? result.error : asAppError(null));
  }

  /** The server lets only a customer order, and the access from the sign-in is older than the profile. */
  private async goOn(): Promise<void> {
    if (!(await this.auth.renew())) {
      await this.auth.signIn(this.returnUrl());
      return;
    }
    void this.cart.reload();
    await this.router.navigateByUrl(this.returnUrl(), { replaceUrl: true });
  }
}
