import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

import { IconComponent } from '../ui/icon.component';

interface NavigationItem {
  readonly label: string;
  readonly path: string;
  readonly icon: ReturnType<IconComponent['name']>;
}

/**
 * The four pages. One list for every width: the stylesheet shows it as tabs at the bottom of a phone and as the side
 * rail from 768px (specs/009 D11). The current page has a saffron block, bold text and aria-current="page".
 */
@Component({
  selector: 'tal-navigation',
  imports: [IconComponent, RouterLink, RouterLinkActive],
  template: `
    <nav class="tal-owner-nav" aria-label="Main navigation">
      <ul class="tal-owner-nav__list">
        @for (item of items; track item.path) {
          <li>
            <a
              class="tal-owner-nav__link"
              [routerLink]="item.path"
              routerLinkActive="tal-owner-nav__link--current"
              ariaCurrentWhenActive="page"
            >
              <span class="tal-owner-nav__icon"><tal-icon [name]="item.icon" /></span>
              <span>{{ item.label }}</span>
            </a>
          </li>
        }
      </ul>
    </nav>
  `,
})
export class NavigationComponent {
  protected readonly items: readonly NavigationItem[] = [
    { label: 'Orders', path: '/orders', icon: 'receipt' },
    { label: 'Menu', path: '/menu', icon: 'flame' },
    { label: 'History', path: '/history', icon: 'list' },
    { label: 'Hours', path: '/hours', icon: 'clock' },
  ];
}
