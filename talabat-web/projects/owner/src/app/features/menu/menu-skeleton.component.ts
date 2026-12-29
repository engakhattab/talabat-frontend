import { Component } from '@angular/core';

/** The first load: grey dishes where the menu will be, as the board has for its orders. */
@Component({
  selector: 'tal-menu-skeleton',
  host: { role: 'status' },
  template: `
    <span class="sr-only">Loading the menu</span>
    <div class="grid gap-5 md:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))]" aria-hidden="true">
      @for (dish of [1, 2, 3, 4, 5, 6]; track dish) {
        <div class="h-20 rounded-tal-lg bg-soft md:h-60"></div>
      }
    </div>
  `,
})
export class MenuSkeletonComponent {}
