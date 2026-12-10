import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * The frame for the screens a person sees before they are an agent at work: the sign-in and sign-out callbacks and
 * the Delivery Agent Application. Same handset column and brand bar as the Delivery shell, but no bottom
 * navigation, because none of the agent's screens is open to them yet.
 */
@Component({
  selector: 'tal-access-shell',
  imports: [RouterOutlet],
  template: `
    <div class="tal-ops-shell">
      <header class="tal-ops-header">
        <span class="font-display text-2xl font-medium">Talabat</span>
        <span class="rounded-tal-sm bg-ink px-2 text-sm font-semibold text-cream">Agent</span>
      </header>
      <main id="main-content" class="tal-ops-main">
        <router-outlet />
      </main>
    </div>
  `,
})
export class AccessShellComponent {}
