import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    @if (signOutError(); as message) {
      <p class="m-0 bg-hibiscus-tint px-3 py-2 text-center text-hibiscus" role="alert">{{ message }}</p>
    }
    <router-outlet />
  `,
})
export class App {
  private readonly auth = inject(AuthStore);

  /** Every other auth error has its own page or view, so it is never said twice. */
  protected readonly signOutError = computed(() => {
    const error = this.auth.error();
    return error?.code === 'signout_failed' ? error.message : null;
  });
}
