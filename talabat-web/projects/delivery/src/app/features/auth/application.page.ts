import { Component, computed, inject, resource } from '@angular/core';
import { ApplicantProfileApiService } from '@talabat/api-delivery';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, ErrorStateComponent, SpinnerComponent } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { DELIVERY_AUTH_OPTIONS } from '../../core/auth/delivery-auth-options';
import { DeliveryErrorCode } from '../../core/errors/delivery-error-code';
import { isDeliveryError } from '../../core/errors/is-delivery-error';
import { AccessUnavailableComponent } from '../../ui/access-unavailable.component';
import { StatePanelComponent } from '../../ui/state-panel.component';

type FailureView = 'no-application' | 'session-ended' | 'access-unavailable' | 'retryable';

/**
 * The signed-in person's Delivery Agent Application, read only (design D3, D23). The backend decides the status;
 * the page only words it. Registration stays on the Identity page, so there is no form and no link to register.
 *
 * - `PendingApproval`: under review, with no time promised (an Admin decides, and the API gives no date).
 * - `Rejected`: not approved, with Sign out.
 * - `Approved` while the token still lacks the role: Continue signs in again, so Identity issues a token with it.
 * - 404 `DeliveryAgentApplicationNotFound`: this account has none. It says how to apply (specs/008 D27), with Sign out only.
 * - `SessionExpired` (401): the auth interceptor has already cleared the session once; the person chooses to sign in
 *   again, so the page never starts a sign-in by itself. `AccessDenied` (403): Sign out only, no retry, no sign-in.
 */
@Component({
  selector: 'tal-application-page',
  imports: [AccessUnavailableComponent, ButtonComponent, ErrorStateComponent, SpinnerComponent, StatePanelComponent],
  template: `
    @if (application.isLoading()) {
      <tal-spinner label="Checking your application" />
    } @else if (failure(); as view) {
      @switch (view) {
        @case ('no-application') {
          <tal-state-panel icon="person" heading="This isn’t an agent account" detail="To apply, sign out and choose “Create an account” with another email." [level]="1">
            <tal-button class="tal-button--fluid mt-2" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
          </tal-state-panel>
        }
        @case ('session-ended') {
          <tal-state-panel icon="lock" heading="Your session has ended" detail="Sign in again to see your application." [level]="1">
            <tal-button class="tal-button--fluid mt-2" (pressed)="signInAgain()">Sign in again</tal-button>
          </tal-state-panel>
        }
        @case ('access-unavailable') {
          <tal-access-unavailable />
        }
        @default {
          <h1 class="tal-ops-page-title">Your application</h1>
          <tal-error-state
            title="We couldn’t load your application"
            description="Check your connection and try again."
            (retry)="application.reload()"
          />
        }
      }
    } @else {
      @switch (status()) {
        @case ('PendingApproval') {
          <tal-state-panel icon="clock" heading="We’re reading your application" detail="You can start when it’s approved." [level]="1">
            <tal-button class="tal-button--fluid mt-2" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
          </tal-state-panel>
        }
        @case ('Rejected') {
          <tal-state-panel icon="cross" heading="Not approved" detail="This account can’t work as an agent." [level]="1">
            <tal-button class="tal-button--fluid mt-2" variant="secondary" (pressed)="signOut()">Sign out</tal-button>
          </tal-state-panel>
        }
        @case ('Approved') {
          <tal-state-panel icon="tick" heading="You’re in!" detail="Sign in once more to start." [level]="1">
            <tal-button class="tal-button--fluid mt-2" (pressed)="signInAgain()">Continue</tal-button>
          </tal-state-panel>
        }
        @default {
          <h1 class="tal-ops-page-title">Your application</h1>
          <tal-error-state
            title="We couldn’t read your application"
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
