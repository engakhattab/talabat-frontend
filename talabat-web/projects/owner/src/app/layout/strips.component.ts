import { Component, DOCUMENT, computed, inject } from '@angular/core';
import { formatStageTime } from '@talabat/shared-util';

import { ActiveOrdersStore } from '../core/orders/active-orders.store';
import { SoundStore } from '../core/sound/sound.store';
import { IconComponent, IconName } from '../ui/icon.component';

interface OwnerStrip {
  readonly tone: 'lost' | 'back' | 'silent';
  readonly icon: IconName;
  readonly heading: string;
  readonly detail: string;
}

/**
 * The strips that stay on every page (board 39, specs/009 D30): one at a time, the most urgent first. A lost
 * connection comes first, then the sound. The paused strip goes between them, with its own ticket.
 *
 * The region is always there and only its text changes, because a screen reader doesn't announce a new region.
 */
@Component({
  selector: 'tal-strips',
  imports: [IconComponent],
  host: { role: 'status', class: 'block' },
  template: `
    @if (strip(); as strip) {
      <div class="strip" [class.strip--back]="strip.tone === 'back'">
        <tal-icon [name]="strip.icon" />
        <p class="strip__words">
          <span class="block text-[1.0625rem] font-semibold">{{ strip.heading }}</span>
          <span class="block text-[0.8125rem]">{{ strip.detail }}</span>
        </p>
        @if (strip.tone === 'silent') {
          <button type="button" class="strip__action" (click)="turnSoundOn()">Turn sound on</button>
        }
      </div>
    }
  `,
  styles: `
    .strip {
      display: flex;
      min-block-size: 4.25rem;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.875rem;
      margin: 0.5rem 1rem;
      border-radius: var(--radius-tal-lg);
      background: var(--color-saffron);
      padding: 0.625rem 1.125rem;
    }

    .strip--back {
      background: var(--color-mint);
      color: var(--color-canvas);
    }

    .strip__words {
      flex: 1 1 9rem;
      margin: 0;
    }

    /* Beside the words, or on a row of its own on a narrow phone. */
    .strip__action {
      min-block-size: var(--tal-touch-target);
      flex: 1 0 auto;
      border-radius: var(--radius-tal-md);
      background: var(--color-canvas);
      padding-inline: 1.125rem;
      font-size: 1.0625rem;
      font-weight: 600;
      cursor: pointer;
    }

    @media (min-width: 48rem) {
      .strip {
        margin: 0.75rem 1.5rem 0.5rem;
      }

      .strip__action {
        flex: none;
      }
    }
  `,
})
export class StripsComponent {
  private readonly orders = inject(ActiveOrdersStore);
  private readonly sound = inject(SoundStore);
  private readonly document = inject(DOCUMENT);

  protected readonly strip = computed<OwnerStrip | null>(() => {
    const since = this.orders.staleSince();
    if (since) {
      return {
        tone: 'lost',
        icon: 'warning',
        heading: `Not up to date since ${formatStageTime(since.toISOString())}`,
        detail: 'Trying again by itself. Call the control room if this lasts.',
      };
    }
    if (this.orders.backAgain()) {
      return { tone: 'back', icon: 'tick', heading: 'Up to date again', detail: 'The board shows everything again' };
    }
    if (!this.sound.on()) {
      return { tone: 'silent', icon: 'bell', heading: 'Sound is off', detail: 'You won’t hear new orders' };
    }
    return null;
  });

  /** The button leaves with its strip, so the page takes the keyboard focus. */
  protected turnSoundOn(): void {
    this.sound.turnOn();
    this.document.getElementById('main-content')?.focus({ preventScroll: true });
  }
}
