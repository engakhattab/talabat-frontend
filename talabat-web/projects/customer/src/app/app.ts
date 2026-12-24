import { Component, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { AuthStore } from '@talabat/core-auth';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  private readonly auth = inject(AuthStore);

  /** What is wrong with the session. A request the server refused belongs to the page that sent it, which says so. */
  protected readonly problem = computed(() => {
    const error = this.auth.error();
    return error?.code === 'authorization_failed' ? null : error;
  });
}

