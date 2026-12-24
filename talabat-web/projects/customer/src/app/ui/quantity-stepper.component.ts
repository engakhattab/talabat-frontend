import { Component, ElementRef, booleanAttribute, effect, inject, input, output, untracked, viewChild } from '@angular/core';

/**
 * How many of a dish are on the tray (DESIGN.md §5.3): one "+" while there are none, then a counter around the number.
 * At one, the minus is a bin, because the next tap takes the dish off.
 *
 * The "+" is the same button all the time, so the keyboard stays on it when the counter appears. When the counter goes
 * away under the finger, the focus moves to the "+", or to the group around it while nothing can be added. It never falls
 * back to the top of the page.
 */
@Component({
  selector: 'tal-quantity-stepper',
  host: { class: 'inline-flex rounded-tal-sm', role: 'group', tabindex: '-1', '[attr.aria-label]': 'name()' },
  template: `
    <div
      class="inline-flex items-center rounded-tal-sm font-bold text-ink"
      [class]="quantity() > 0 ? 'bg-canvas ring-[1.5px] ring-line' : ''"
    >
      @if (quantity() > 0) {
        <button
          #minus
          type="button"
          class="grid size-(--tal-touch-target) place-items-center rounded-tal-sm hover:bg-soft"
          [attr.aria-label]="quantity() === 1 ? 'Take ' + name() + ' off your tray' : 'Take off one ' + name()"
          (click)="remove.emit()"
        >
          <svg
            class="size-[1.125rem]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path [attr.d]="quantity() === 1 ? 'M5 7h14M9.5 7V4.5h5V7M7 7l1 13h8l1-13' : 'M5 12h14'"></path>
          </svg>
        </button>
        <span class="min-w-6 text-center"><span class="tal-visually-hidden">On your tray:&ngsp;</span>{{ quantity() }}</span>
      }
      <button
        #plus
        type="button"
        class="grid size-(--tal-touch-target) place-items-center rounded-tal-sm disabled:cursor-not-allowed"
        [class]="
          !canAdd()
            ? 'bg-soft text-muted-ink ring-[1.5px] ring-line'
            : quantity() > 0
              ? 'hover:bg-soft'
              : 'bg-action text-canvas hover:bg-action-hover'
        "
        [disabled]="!canAdd()"
        [attr.aria-label]="quantity() > 0 ? 'Add one more ' + name() : 'Add ' + name() + ' to your tray'"
        (click)="add.emit()"
      >
        <svg
          [class]="quantity() > 0 ? 'size-[1.125rem]' : 'size-[1.375rem]'"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          stroke-width="2"
          stroke-linecap="round"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14"></path>
        </svg>
      </button>
    </div>
  `,
})
export class QuantityStepperComponent {
  /** The dish, for the names of the buttons. */
  readonly name = input.required<string>();
  readonly quantity = input.required<number>();
  readonly canAdd = input(true, { transform: booleanAttribute });

  readonly add = output<void>();
  readonly remove = output<void>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly minus = viewChild<ElementRef<HTMLButtonElement>>('minus');
  private readonly plus = viewChild.required<ElementRef<HTMLButtonElement>>('plus');

  constructor() {
    effect(() => {
      if (this.quantity() > 0) return;
      // The minus is about to leave the page. Only take its focus over, never somebody else's.
      const minus = untracked(this.minus)?.nativeElement;
      if (!minus || minus !== document.activeElement) return;
      (untracked(this.canAdd) ? untracked(this.plus) : this.host).nativeElement.focus();
    });
  }
}
