import { Component, ElementRef, input, output, viewChild } from '@angular/core';
import { OrderRingComponent, OrderRingSegments, OrderRingState } from '@talabat/shared-ui';

import { IconComponent } from '../../ui/icon.component';

/** The dark header of a delivery step (board 66): the ring, where the agent stands, and the order number. */
@Component({
  selector: 'tal-step-header',
  imports: [IconComponent, OrderRingComponent],
  template: `
    <header class="tal-ops-header tal-on-night">
      @if (canGoBack()) {
        <button type="button" class="tal-ops-back" aria-label="Back to the address" (click)="back.emit()">
          <tal-icon class="rtl:-scale-x-100" name="back" [size]="28" />
        </button>
      }
      <tal-order-ring class="shrink-0" [filled]="filled()" [state]="ringState()" [size]="48" />
      <div class="min-w-0 flex-1">
        @if (eyebrow()) {
          <p class="tal-ops-header__small">{{ eyebrow() }}</p>
        }
        <h1 #title class="tal-ops-header__title" tabindex="-1">{{ heading() }}</h1>
      </div>
      @if (orderId(); as number) {
        <span class="tal-ops-header__number"><span class="sr-only">Order </span>#{{ number }}</span>
      }
    </header>
  `,
})
export class StepHeaderComponent {
  readonly heading = input.required<string>();
  readonly eyebrow = input<string | null>(null);
  readonly orderId = input<number | null>(null);
  readonly filled = input<OrderRingSegments>(0);
  readonly ringState = input<OrderRingState>('active');
  readonly canGoBack = input(false);

  readonly back = output<void>();

  private readonly title = viewChild.required<ElementRef<HTMLElement>>('title');

  focus(): void {
    this.title().nativeElement.focus();
  }
}
