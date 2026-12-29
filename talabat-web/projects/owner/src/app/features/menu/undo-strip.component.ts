import { BreakpointObserver } from '@angular/cdk/layout';
import { Component, booleanAttribute, computed, inject, input, output } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FixedNumberComponent, StripComponent } from '@talabat/shared-ui';

import { IconComponent } from '../../ui/icon.component';
import { UndoOffer } from './undo-offer';

/** Where the stylesheet turns the tabs into the rail (specs/009 D11). */
const RAIL_WIDTH = '(min-width: 48rem)';

/** "Lentil Soup is off", with the seconds left to undo it (boards 32 and 38). The page says it to a screen reader. */
@Component({
  selector: 'tal-undo-strip',
  imports: [FixedNumberComponent, IconComponent, StripComponent],
  template: `
    <tal-strip [heading]="offer().name + ' is ' + (offer().on ? 'on' : 'off')" [detail]="detail()">
      <tal-icon strip-start name="tick" />
      <button
        strip-end
        type="button"
        class="undo"
        [attr.aria-label]="'Undo ' + offer().name"
        [attr.aria-disabled]="busy() ? 'true' : null"
        [attr.aria-busy]="busy() ? 'true' : null"
        [disabled]="disabled()"
        (click)="press()"
      >
        Undo <tal-fixed-number class="undo__time" aria-hidden="true" [value]="time()" />
      </button>
    </tal-strip>
  `,
  styles: `
    .undo {
      display: flex;
      min-block-size: var(--tal-touch-target);
      flex: none;
      align-items: center;
      gap: 0.625rem;
      border-radius: var(--radius-tal-md);
      background: var(--color-canvas);
      padding-inline: 1.125rem;
      color: var(--color-ink);
      font-size: 1.0625rem;
      font-weight: 600;
      cursor: pointer;
    }

    .undo:disabled,
    .undo[aria-busy='true'] {
      cursor: not-allowed;
      opacity: 0.6;
    }

    .undo__time {
      color: var(--color-muted-ink);
    }
  `,
})
export class UndoStripComponent {
  readonly offer = input.required<UndoOffer>();
  /** Keeps the keyboard focus while the server answers, as the switch does. */
  readonly busy = input(false, { transform: booleanAttribute });
  readonly disabled = input(false, { transform: booleanAttribute });

  readonly undone = output();

  /** A phone has room for one line (board 38). */
  private readonly width = toSignal(inject(BreakpointObserver).observe(RAIL_WIDTH), { requireSync: true });

  protected readonly time = computed(() => `0:${String(this.offer().secondsLeft).padStart(2, '0')}`);
  protected readonly detail = computed(() => {
    if (!this.width().matches) return null;
    return this.offer().on ? 'Customers can order it again' : 'Customers can’t order it now';
  });

  protected press(): void {
    if (!this.busy()) this.undone.emit();
  }
}
