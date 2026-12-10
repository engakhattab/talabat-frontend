import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface BottomNavItem {
  readonly label: string;
  readonly path: string;
  readonly icon: string;
}

/**
 * Thumb-reach navigation between the agent's three screens (design D18, user story 58). The current tab is
 * announced with aria-current="page" and marked by weight and an indicator bar, not by colour alone.
 */
@Component({
  selector: 'tal-bottom-nav',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <nav class="tal-ops-bottom-nav" aria-label="Main navigation">
      <ul class="grid grid-cols-3">
        @for (item of items; track item.path) {
          <li>
            <a
              class="tal-ops-nav-link"
              [routerLink]="item.path"
              routerLinkActive="tal-ops-nav-link--current"
              ariaCurrentWhenActive="page"
            >
              <svg
                class="h-6 w-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <path [attr.d]="item.icon"></path>
              </svg>
              <span>{{ item.label }}</span>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class BottomNavComponent {
  protected readonly items: readonly BottomNavItem[] = [
    { label: 'Queue', path: '/queue', icon: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01' },
    { label: 'Active', path: '/active', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z' },
    { label: 'History', path: '/history', icon: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2' },
  ];
}
