import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Shown for any address the app doesn't know, with the way back to the market. */
@Component({
  selector: 'tal-not-found-page',
  imports: [RouterLink],
  template: `
    <div class="mx-auto w-full max-w-lg">
      <h1 class="tal-display m-0 text-[2.125rem]">This page isn’t here</h1>
      <p class="mt-2 mb-0 text-muted-ink">The link may be old. Your tray and your orders are safe.</p>
      <a class="tal-button tal-button--primary tal-button--size-lg mt-5 w-full" routerLink="/restaurants">See who’s open</a>
    </div>
  `,
})
export class NotFoundPage {}
