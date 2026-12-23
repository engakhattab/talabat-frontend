import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { MAIN_LINKS } from './main-links';

/** The phone's navigation (DESIGN.md §5.4). The current tab is darker, bolder and announced, never only a colour. */
@Component({
  selector: 'tal-tab-bar',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="border-t border-line bg-canvas pb-[env(safe-area-inset-bottom)]" aria-label="Main navigation">
      <ul class="m-0 grid list-none grid-cols-3 p-0" role="list">
        @for (link of links; track link.path) {
          <li>
            <a
              class="m-1.5 flex min-h-[calc(var(--tal-tab-bar-size)-0.75rem)] flex-col items-center justify-center gap-0.5 rounded-tal-sm text-xs no-underline"
              [routerLink]="link.path"
              routerLinkActive
              #active="routerLinkActive"
              ariaCurrentWhenActive="page"
              [class]="active.isActive ? 'font-bold text-ink' : 'font-medium text-muted-ink hover:text-ink'"
            >
              <svg
                class="size-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="link.icon"></path>
              </svg>
              {{ link.label }}
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class TabBarComponent {
  protected readonly links = MAIN_LINKS;
}
