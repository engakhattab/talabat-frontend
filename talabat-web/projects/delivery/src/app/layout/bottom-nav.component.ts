import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

interface BottomNavItem {
  readonly label: string;
  readonly path: string;
  readonly icon: string;
}

/**
 * Thumb-reach navigation between the agent's three screens (DESIGN.md §8.1; specs/008 D19 names the tabs). The current tab is
 * announced with aria-current="page" and marked by weight and a saffron pill behind its icon, not by colour alone.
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
              <span class="tal-ops-nav-icon">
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
                <path [attr.d]="item.icon"></path>
              </svg>
              </span>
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
    { label: 'Work', path: '/queue', icon: 'M5 8h14l1 12.5H4zM8.5 8V7a3.5 3.5 0 0 1 7 0v1' },
    {
      label: 'Delivery',
      path: '/active',
      icon: 'M9.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM21.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0zM6 16.5 9.5 9H15l3 7.5M9 12.5h6.5M8 9h3',
    },
    { label: 'History', path: '/history', icon: 'M9 6h11M9 12h11M9 18h11M4.5 6h.1M4.5 12h.1M4.5 18h.1' },
  ];
}
