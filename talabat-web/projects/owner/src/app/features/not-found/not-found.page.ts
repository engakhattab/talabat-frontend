import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

/** Shown for any unknown address, inside the shell, with the way back to the orders. */
@Component({
  selector: 'tal-not-found-page',
  imports: [RouterLink],
  template: `
    <h1 class="tal-display m-0 text-[2.125rem]">Page not found</h1>
    <p class="mb-5 mt-1 text-muted-ink">This page isn’t in the kitchen app.</p>
    <a class="tal-button tal-button--primary" routerLink="/orders">Back to orders</a>
  `,
})
export class NotFoundPage {}
