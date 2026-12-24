import { Component, booleanAttribute, input, linkedSignal, output } from '@angular/core';
import { MoneyPipe } from '@talabat/shared-util';

import { QuantityStepperComponent } from '../../../ui/quantity-stepper.component';
import { TrayLine } from '../tray-line';

/** One dish on the tray (board 61): its photo, name, amount and counter, or "Ran out" and the way to take it off. */
@Component({
  selector: 'tal-tray-line',
  imports: [MoneyPipe, QuantityStepperComponent],
  host: { class: 'flex flex-wrap items-center gap-x-3 gap-y-2' },
  template: `
    @let dish = line();
    <div class="size-14 flex-none overflow-hidden rounded-tal-md bg-soft">
      @if (photo(); as url) {
        <img
          alt=""
          class="size-full object-cover"
          [class]="dish.problem ? 'opacity-50 grayscale' : ''"
          [src]="url"
          decoding="async"
          (error)="photo.set(null)"
        />
      }
    </div>
    <!-- Below this width the counter goes to a row of its own, so the name keeps enough room. -->
    <div class="min-w-0 flex-1 basis-24 break-words">
      <h3 class="font-semibold" [class.text-muted-ink]="dish.problem">{{ dish.item.productName }}</h3>
      @if (dish.problem) {
        <p class="mt-1 inline-flex items-center gap-1.5 rounded-tal-xs bg-hibiscus-tint px-2.5 py-1 text-[0.8125rem] font-semibold text-hibiscus">
          <svg
            class="size-4 flex-none"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M12 4 21 20H3zM12 10v4.5M12 17v.3"></path>
          </svg>
          {{ dish.problem }}
        </p>
      } @else {
        <p class="text-[0.8125rem] text-muted-ink">{{ dish.item.lineTotal | talMoney }}</p>
      }
    </div>
    @if (dish.problem) {
      <button
        type="button"
        class="ms-auto min-h-(--tal-touch-target) flex-none rounded-tal-sm border-[1.5px] border-ink bg-canvas px-3.5 font-semibold hover:bg-soft"
        [attr.aria-label]="'Take it off: ' + dish.item.productName"
        (click)="takeOff.emit()"
      >
        Take it off
      </button>
    } @else {
      <tal-quantity-stepper
        class="ms-auto flex-none"
        [name]="dish.item.productName"
        [quantity]="dish.item.quantity"
        [canAdd]="canAdd()"
        (add)="changeBy.emit(1)"
        (remove)="changeBy.emit(-1)"
      />
    }
  `,
})
export class TrayLineComponent {
  readonly line = input.required<TrayLine>();
  /** Whether the kitchen takes one more. A closed one doesn't, but anything can always leave the tray. */
  readonly canAdd = input(true, { transform: booleanAttribute });

  readonly changeBy = output<1 | -1>();
  readonly takeOff = output<void>();

  /** The photo to show, or `null` when the dish has none or it did not load. */
  protected readonly photo = linkedSignal(() => this.line().photo);
}
