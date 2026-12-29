import { Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FixedNumberComponent } from '@talabat/shared-ui';

import { TicketRequest } from '../core/orders/ticket-request';
import { WaitingOrders } from '../core/orders/waiting-orders';
import { IconComponent } from '../ui/icon.component';

interface BarWords {
  readonly heading: string;
  readonly detail: string;
  /** The same for a phone, where a long line has no room. */
  readonly shortHeading: string;
  readonly shortDetail: string;
  /** For a screen reader. Without the time, or it would be read all the time. */
  readonly spoken: string;
}

/**
 * The order bar (boards 30, 31 and 38, specs/009 D19): on every page while an order waits, with the oldest one and its time
 * left. It never covers anything.
 */
@Component({
  selector: 'tal-order-bar',
  imports: [FixedNumberComponent, IconComponent],
  template: `
    <p class="sr-only" role="status">{{ words()?.spoken }}</p>
    @if (words(); as words) {
      <div class="bar" role="region" aria-label="Waiting orders" [class.bar--urgent]="waiting.urgent()" [attr.data-urgent]="waiting.urgent()">
        <tal-icon class="bar__bell" name="bell" [size]="28" />
        <p class="bar__words bar__words--short">
          <span class="bar__heading">{{ words.shortHeading }}</span>
          <span class="bar__detail">{{ words.shortDetail }}</span>
        </p>
        <p class="bar__words bar__words--long">
          <span class="bar__heading">{{ words.heading }}</span>
          <span class="bar__detail">{{ words.detail }}</span>
        </p>
        @if (waiting.time()?.clock; as clock) {
          <tal-fixed-number class="bar__time" [value]="clock" />
        }
        <button type="button" class="bar__show" [attr.aria-label]="'Show ' + waiting.oldest()?.id" (click)="show()">
          Show<span class="bar__number">&nbsp;{{ waiting.oldest()?.id }}</span>
        </button>
      </div>
    }
  `,
  styles: `
    .bar {
      display: flex;
      box-sizing: border-box;
      min-block-size: 4.75rem;
      align-items: center;
      gap: 0.5rem;
      margin: 0.25rem 1rem 0.5rem;
      border-radius: var(--radius-tal-lg);
      background: var(--color-aubergine);
      padding: 0.5rem 0.625rem 0.5rem 0.875rem;
      color: var(--color-canvas);
    }

    .bar--urgent {
      background: var(--color-hibiscus);
    }

    .bar__words {
      min-inline-size: 0;
      flex: 1;
      margin: 0;
      line-height: 1.2;
      overflow-wrap: anywhere;
    }

    .bar__words--long,
    .bar__number {
      display: none;
    }

    .bar__heading {
      display: block;
      font-size: 1.0625rem;
      font-weight: 600;
    }

    .bar__detail {
      display: block;
      margin-block-start: 0.125rem;
      font-size: 0.8125rem;
    }

    .bar__time {
      flex: none;
      font-size: 1.375rem;
      font-weight: 700;
    }

    .bar__show {
      min-block-size: var(--tal-touch-target);
      flex: none;
      border-radius: var(--radius-tal-md);
      background: var(--color-canvas);
      padding-inline: 0.875rem;
      color: var(--color-ink);
      font-size: 1.0625rem;
      font-weight: 600;
      cursor: pointer;
    }

    @media (min-width: 48rem) {
      .bar {
        margin: 0.75rem 1.5rem 0.5rem;
        gap: 1.125rem;
        padding-inline-start: 1.5rem;
      }

      .bar__words--short {
        display: none;
      }

      .bar__words--long {
        display: block;
      }

      .bar__heading {
        font-size: 1.125rem;
      }

      .bar__show {
        padding-inline: 1.125rem;
      }

      .bar__number {
        display: inline;
      }

      .bar__time {
        font-size: 1.75rem;
      }
    }
  `,
})
export class OrderBarComponent {
  protected readonly waiting = inject(WaitingOrders);
  private readonly ticket = inject(TicketRequest);
  private readonly router = inject(Router);

  protected readonly words = computed<BarWords | null>(() => {
    const oldest = this.waiting.oldest();
    const time = this.waiting.time();
    if (!oldest || !time) return null;

    const { id, customerFirstName: name } = oldest;
    const more = this.waiting.orders().length - 1;
    if (time.state === 'late') {
      return {
        heading: `Order ${id} is ${time.lateBy.toLowerCase()}`,
        detail: more > 0 ? `${name}, and ${more} more ${more === 1 ? 'is' : 'are'} waiting` : name,
        shortHeading: `${id} is late`,
        shortDetail: more > 0 ? `${name}, and ${more} more` : name,
        spoken: `Order ${id} is late`,
      };
    }
    if (more > 0) {
      const heading = `${more + 1} orders are waiting for your answer`;
      return {
        heading,
        detail: `Oldest: ${id}, ${name}`,
        shortHeading: `${more + 1} waiting`,
        shortDetail: `Oldest: ${id}`,
        spoken: `${heading}. Oldest: ${id}, ${name}`,
      };
    }
    if (time.state === 'urgent') {
      const heading = `Order ${id} needs an answer`;
      return { heading, detail: name, shortHeading: '1 waiting', shortDetail: `${id}, ${name}`, spoken: heading };
    }
    const detail = `${id}, ${name}`;
    return { heading: '1 new order', detail, shortHeading: '1 new', shortDetail: detail, spoken: `1 new order: ${detail}` };
  });

  protected async show(): Promise<void> {
    const oldest = this.waiting.oldest();
    if (!oldest) return;
    this.ticket.show(oldest.id);
    await this.router.navigateByUrl('/orders');
    // The board didn't open, and a later visit must not jump to this ticket.
    if (!this.router.url.startsWith('/orders')) this.ticket.done();
  }
}
