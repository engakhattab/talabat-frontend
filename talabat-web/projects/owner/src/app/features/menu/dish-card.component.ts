import { Component, booleanAttribute, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProductResponse } from '@talabat/api-owner';
import { SwitchComponent } from '@talabat/shared-ui';
import { MoneyPipe } from '@talabat/shared-util';

import { DishPhotoComponent } from '../../ui/dish-photo.component';

/**
 * One dish of the menu: a row on a phone (board 38), a card from 768px (board 32). All of it opens the dish, and the
 * switch lies above that.
 */
@Component({
  selector: 'tal-dish-card',
  imports: [DishPhotoComponent, MoneyPipe, RouterLink, SwitchComponent],
  host: { '[class.off]': '!dish().isAvailable' },
  template: `
    <tal-dish-photo class="photo" [url]="dish().imageUrl" [off]="!dish().isAvailable">No photo yet</tal-dish-photo>
    <h3 class="name"><a [routerLink]="['/menu', dish().id]" [attr.aria-current]="open() ? 'true' : null">{{ dish().name }}</a></h3>
    <p class="price">{{ { amount: dish().price, currency: 'EGP' } | talMoney }}</p>
    <tal-switch
      class="switch"
      [label]="dish().name"
      [checked]="dish().isAvailable"
      [busy]="busy()"
      [disabled]="disabled()"
      (switched)="switched.emit($event)"
    />
    @if (failed()) {
      <p class="problem" role="alert">That didn’t go through. Try again.</p>
    }
  `,
  styles: `
    :host {
      position: relative;
      display: grid;
      grid-template: 'photo name switch' auto 'photo price switch' auto 'problem problem problem' auto / auto minmax(0, 1fr) auto;
      align-items: center;
      column-gap: 0.75rem;
      padding-block: 0.625rem;
    }

    .photo {
      grid-area: photo;
      inline-size: 3.5rem;
      block-size: 3.5rem;
      border-radius: var(--radius-tal-sm);
      font-size: 0.75rem;
    }

    .name {
      grid-area: name;
      align-self: end;
      margin: 0;
      font-size: 1.0625rem;
      font-weight: 600;
      overflow-wrap: anywhere;
    }

    .name a {
      color: inherit;
      text-decoration: none;
    }

    /* The whole dish is the link. */
    .name a::after {
      position: absolute;
      inset: 0;
      border-radius: var(--radius-tal-lg);
      content: '';
    }

    .name a:focus-visible {
      box-shadow: none;
    }

    .name a:focus-visible::after {
      box-shadow: var(--tal-focus-ring);
    }

    .price {
      grid-area: price;
      align-self: start;
      margin: 0;
      font-weight: 700;
    }

    :host(.off) .name,
    :host(.off) .price {
      color: var(--color-muted-ink);
    }

    .switch {
      position: relative;
      z-index: 1;
      grid-area: switch;
    }

    .problem {
      grid-area: problem;
      margin: 0.5rem 0 0;
      color: var(--color-hibiscus);
      font-weight: 600;
    }

    @media (min-width: 48rem) {
      :host {
        grid-template: 'photo photo' auto 'name name' 1fr 'price switch' auto 'problem problem' auto / minmax(0, 1fr) auto;
        block-size: 100%;
        border-radius: var(--radius-tal-lg);
        background: var(--color-canvas);
        box-shadow: var(--shadow-tal-sm);
        padding: 0 1.125rem 0.375rem;
      }

      .photo {
        inline-size: auto;
        block-size: auto;
        aspect-ratio: 21 / 10;
        margin-inline: -1.125rem;
        border-radius: var(--radius-tal-lg) var(--radius-tal-lg) 0 0;
        font-size: 0.9375rem;
      }

      .name {
        align-self: start;
        margin-block-start: 0.875rem;
      }

      .price {
        align-self: center;
        font-size: 1.0625rem;
      }

      .problem {
        margin-block: 0 0.75rem;
      }
    }
  `,
})
export class DishCardComponent {
  readonly dish = input.required<ProductResponse>();
  /** It is open in the form beside the list. */
  readonly open = input(false, { transform: booleanAttribute });
  readonly busy = input(false, { transform: booleanAttribute });
  readonly failed = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly switched = output<boolean>();
}
