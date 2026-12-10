import { Component, computed, inject, resource } from '@angular/core';
import { ApplicantProfileApiService } from '@talabat/api-delivery';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, ErrorStateComponent, SpinnerComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DeliveryErrorCode, isDeliveryError } from '../../core/errors/delivery-error';

type FailureView = 'no-application' | 'session-ended' | 'access-unavailable' | 'retryable';

/**
 * The signed-in person's Delivery Agent Application, read only (design D3, D23). The backend decides the status;
 * the page only words it. Registration stays on the Identity page, so there is no form and no link to register.
 *
 * - `PendingApproval`: under review, with no time promised (an Admin decides, and the API gives no date).
 * - `Rejected`: not approved, with Sign out.
 * - `Approved` while the token still lacks the role: Continue signs in again, so Identity issues a token with it.
 * - 404 `DeliveryAgentApplicationNotFound`: this account has none, with Sign out only.
 * - `SessionExpired` (401): the auth interceptor has already cleared the session once; the person chooses to sign in
 *   again, so the page never starts a sign-in by itself. `AccessDenied` (403): Sign out only, no retry, no sign-in.
 */
@Component({
  selector: 'tal-application-page',
  imports: [ButtonComponent, ErrorStateComponent, SpinnerComponent],
  template: `
    @if (application.isLoading()) {
      <tal-spinner label="Checking your application" />
    } @else if (failure(); as view) {
      @switch (view) {
        @case ('no-application') {
          <h1 class="tal-ops-page-title">This account has no Delivery Agent Application</h1>
          <p class="text-muted-ink">Sign out, then sign in with the account you applied with.</p>
          <tal-button class="mt-6 w-full" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
        }
        @case ('session-ended') {
          <h1 class="tal-ops-page-title">Your session has ended</h1>
          <p class="text-muted-ink">Sign in again to see your application.</p>
          <tal-button class="mt-6 w-full" size="lg" (pressed)="signInAgain()">Sign in again</tal-button>
        }
        @case ('access-unavailable') {
          <h1 class="tal-ops-page-title">Access unavailable</h1>
          <p class="text-muted-ink">This account cannot use the agent app. Sign out to switch accounts.</p>
          <tal-button class="mt-6 w-full" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
        }
        @default {
          <h1 class="tal-ops-page-title">Your application</h1>
          <tal-error-state
            title="We could not load your application"
            description="Check your connection and try again."
            (retry)="application.reload()"
          />
        }
      }
    } @else {
      @switch (status()) {
        @case ('PendingApproval') {
          <h1 class="tal-ops-page-title">Your application is under review</h1>
          <p class="text-muted-ink">
            An Admin is reviewing your Delivery Agent Application. You can start taking deliveries once it is approved.
          </p>
          <tal-button class="mt-6 w-full" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
        }
        @case ('Rejected') {
          <h1 class="tal-ops-page-title">Your application was not approved</h1>
          <p class="text-muted-ink">This account cannot work as a Delivery Agent.</p>
          <tal-button class="mt-6 w-full" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
        }
        @case ('Approved') {
          <h1 class="tal-ops-page-title">Your application was approved</h1>
          <p class="text-muted-ink">Continue to sign in again with your new agent access.</p>
          <tal-button class="mt-6 w-full" size="lg" (pressed)="signInAgain()">Continue</tal-button>
        }
        @default {
          <h1 class="tal-ops-page-title">Your application</h1>
          <tal-error-state
            title="We could not read your application"
            description="Try again in a moment."
            (retry)="application.reload()"
          />
        }
      }
    }
  `,
})
export class ApplicationPage {
  private readonly api = inject(ApplicantProfileApiService);
  private readonly auth = inject(AuthStore);

  protected readonly application = resource({
    loader: () => firstValueFrom(this.api.getDeliveryApplicantApplication()),
  });

  protected readonly failure = computed<FailureView | null>(() => {
    const error = unwrapResourceError(this.application.error());
    if (error === undefined) return null;
    if (!isDeliveryError(error)) return 'retryable';
    switch (error.code) {
      case DeliveryErrorCode.DeliveryAgentApplicationNotFound:
        return 'no-application';
      case DeliveryErrorCode.SessionExpired:
        return 'session-ended';
      case DeliveryErrorCode.AccessDenied:
        return 'access-unavailable';
      default:
        return 'retryable';
    }
  });

  protected readonly status = computed(() =>
    this.application.hasValue() ? this.application.value().applicationStatus : undefined,
  );

  protected signOut(): void {
    void this.auth.signOut().catch(() => undefined);
  }

  /** Approved (or session ended): a fresh sign-in, so Identity issues a token that carries the current roles. */
  protected signInAgain(): void {
    void this.auth.signIn(DELIVERY_AUTH_OPTIONS.fallbackUrl).catch(() => undefined);
  }
}

/** `resource` wraps a rejection that is not an `Error` (our typed `DeliveryError` is a plain object) in `.cause`. */
function unwrapResourceError(error: Error | undefined): unknown {
  return error !== undefined && error.cause !== undefined ? error.cause : error;
}
