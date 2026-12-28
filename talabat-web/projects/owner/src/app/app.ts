import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: `
    @if (auth.error(); as error) {
      <p class="m-0 bg-hibiscus-tint px-3 py-2 text-center text-hibiscus" role="alert">{{ error.message }}</p>
    }
    <router-outlet />
  `,
})
export class App {
  protected readonly auth = inject(AuthStore);
}
