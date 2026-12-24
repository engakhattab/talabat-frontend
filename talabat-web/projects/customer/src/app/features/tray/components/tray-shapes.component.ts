import { Component } from '@angular/core';

/** Grey shapes in the layout of a ticket, while the tray is on its way (board 64). */
@Component({
  selector: 'tal-tray-shapes',
  host: { class: 'block' },
  template: `
    <div role="status">
      <span class="tal-visually-hidden">Loading your tray</span>
      <div class="rounded-tal-lg bg-canvas p-4 shadow-tal-sm motion-safe:animate-pulse" aria-hidden="true">
        @for (shape of [1, 2]; track shape) {
          <div class="flex items-center gap-3 py-2.5">
            <div class="size-14 flex-none rounded-tal-md bg-line"></div>
            <div class="flex-1">
              <div class="h-4 w-3/5 rounded-tal-xs bg-line"></div>
              <div class="mt-2 h-3.5 w-1/4 rounded-tal-xs bg-line"></div>
            </div>
          </div>
        }
        <div class="mt-4 h-4 w-1/2 rounded-tal-xs bg-line"></div>
        <div class="mt-5 h-7 w-full rounded-tal-xs bg-line"></div>
      </div>
    </div>
  `,
})
export class TrayShapesComponent {}
