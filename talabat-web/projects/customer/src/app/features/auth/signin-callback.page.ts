import { Component, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';
import { ButtonComponent, SpinnerComponent } from '@talabat/shared-ui';

import { RememberedDishStore } from '../../core/cart-entry/remembered-dish.store';

@Component({
  selector: 'tal-signin-callback-page',
  imports: [ButtonComponent, SpinnerComponent],
  template: `
    <main class="mx-auto grid min-h-[60vh] max-w-xl place-items-center px-3 py-8">
      <section class="text-center" aria-live="polite">
        @if (failed()) {
          <h1 class="tal-display m-0 text-[2.125rem]">Sign-in was not completed</h1>
          <p class="mt-2 mb-0 text-muted-ink">
            The response could not be verified. Start sign-in again safely.
          </p>
          <tal-button class="tal-button--fluid mt-5" size="lg" (pressed)="retry()">Try sign-in again</tal-button>
        } @else {
          <tal-spinner label="Completing sign-in" />
          <h1 class="tal-display mt-3 mb-0 text-[1.625rem]">Completing sign-in</h1>
        }
      </section>
    </main>
  `,
})
export class SigninCallbackPage implements OnInit {
  private readonly auth = inject(AuthStore);
  private readonly router = inject(Router);
  private readonly remembered = inject(RememberedDishStore);
  /** Its own signal: the next attempt clears the error of the store, and the button must stay (it may come back). */
  protected readonly failed = signal(false);

  ngOnInit(): void {
    void this.processCallback();
  }

  /**
   * A guest who came for a dish still gets back to its kitchen (specs/008, D7). When sign-in cannot start, the line on
   * top of the app says so and this page stays: leaving for the market would forget the dish (`forgetAbandonedDish`).
   */
  protected retry(): void {
    const dish = this.remembered.peek();
    void this.auth.signIn(dish ? `/restaurants/${dish.restaurantId}` : '/restaurants').catch(() => undefined);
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
