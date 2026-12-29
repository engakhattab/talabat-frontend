import { Component, DOCUMENT, computed, inject } from '@angular/core';
import { PlateComponent } from '@talabat/shared-ui';
import { formatStageTime } from '@talabat/shared-util';

import { KitchenStore } from '../core/kitchen/kitchen.store';
import { ActiveOrdersStore } from '../core/orders/active-orders.store';
import { injectRefocus } from '../core/page/inject-refocus';
import { SoundStore } from '../core/sound/sound.store';
import { IconComponent, IconName } from '../ui/icon.component';

interface OwnerStrip {
  readonly tone: 'lost' | 'back' | 'paused' | 'silent';
  /** Without one the strip shows the empty plate. */
  readonly icon: IconName | null;
  readonly heading: string;
  readonly detail: string;
}

/**
 * The strips that stay on every page (board 39, specs/009 D30): one at a time, the most urgent first. A lost
 * connection comes first, then a pause, then the sound.
 *
 * The region is always there and only its text changes, because a screen reader doesn't announce a new region.
 */
@Component({
  selector: 'tal-strips',
  imports: [IconComponent, PlateComponent],
  host: { role: 'status', class: 'block' },
  template: `
    @if (strip(); as strip) {
      <div class="strip" [class.strip--back]="strip.tone === 'back'" [class.strip--paused]="strip.tone === 'paused'">
        @if (strip.icon; as icon) {
          <tal-icon [name]="icon" />
        } @else {
          <tal-plate [open]="false" [label]="strip.heading" labelHidden [size]="36" aria-hidden="true" />
        }
        <p class="strip__words">
          <span class="block text-[1.0625rem] font-semibold">{{ strip.heading }}</span>
          <span class="block text-[0.8125rem]">{{ strip.detail }}</span>
        </p>
        @if (strip.tone === 'silent') {
          <button type="button" class="strip__action" (click)="turnSoundOn()">Turn sound on</button>
        } @else if (strip.tone === 'paused') {
          <button type="button" class="strip__action" [disabled]="kitchens.switching()" [attr.aria-busy]="kitchens.switching() || null" (click)="startAgain()">
            Start taking orders
          </button>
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

    .strip--paused {
      background: var(--color-night);
      color: var(--color-canvas);
    }

    /* The dark ring of the page would disappear on night. */
    .strip--paused .strip__action:focus-visible {
      box-shadow: 0 0 0 2px var(--color-night), 0 0 0 5px var(--color-canvas);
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
      color: var(--color-ink);
      cursor: pointer;
    }

    .strip__action:disabled {
      border: 1px solid var(--color-line);
      background: var(--color-soft);
      color: var(--color-muted-ink);
      cursor: progress;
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
  protected readonly kitchens = inject(KitchenStore);
  private readonly orders = inject(ActiveOrdersStore);
  private readonly sound = inject(SoundStore);
  private readonly document = inject(DOCUMENT);
  private readonly refocus = injectRefocus();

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
    if (this.kitchens.paused()) {
      return {
        tone: 'paused',
        icon: null,
        heading: 'You’re paused',
        detail: this.kitchens.switchFailed()
          ? 'That didn’t go through. Try again.'
          : 'Customers see you as closed. Orders on the board carry on.',
      };
    }
    if (!this.sound.on()) {
      return { tone: 'silent', icon: 'bell', heading: 'Sound is off', detail: 'You won’t hear new orders' };
    }
    return null;
  });

  protected async startAgain(): Promise<void> {
    await this.kitchens.setPaused(false);
    this.refocus('.strip__action');
  }

  /** The button leaves with its strip, so the page takes the keyboard focus. */
  protected turnSoundOn(): void {
    this.sound.turnOn();
    this.document.getElementById('main-content')?.focus({ preventScroll: true });
  }
}
