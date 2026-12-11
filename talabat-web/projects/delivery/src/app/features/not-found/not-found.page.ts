import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Shown for any unknown Delivery URL, inside the shell, with the primary way back to the queue. */
@Component({
  selector: 'tal-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="tal-state tal-state--error">
      <h1 class="tal-ops-page-title">Page not found</h1>
      <p>This page does not exist in the agent app.</p>
    </div>
    <a class="tal-button tal-button--primary tal-button--size-lg mt-6 w-full" routerLink="/queue">Back to the queue</a>
  `,
})
export class NotFoundPage {}
