import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, computed, inject } from '@angular/core';
import { OwnerOrderResponse } from '@talabat/api-owner';
import { ButtonComponent, OrderRingComponent } from '@talabat/shared-ui';

import { OvertakenStep } from '../../core/orders/overtaken-step';

/** "Someone was faster" (board 34, specs/009 D23): what happened to the order just before the tap. */
@Component({
  selector: 'tal-overtaken-dialog',
  imports: [ButtonComponent, OrderRingComponent],
  template: `
    <div class="tal-owner-dialog flex items-start gap-4">
      @if (gone()) {
        <tal-order-ring [filled]="0" state="ended" [size]="64" />
      }
      <div class="min-w-0 flex-1">
        <h2 class="tal-display m-0 text-2xl wrap-anywhere" tabindex="-1">{{ heading() }}</h2>
        <p class="mb-4 mt-1 text-muted-ink">{{ detail() }}</p>
        <tal-button class="tal-button--fluid" (pressed)="close()">OK</tal-button>
      </div>
    </div>
  `,
})
export class OvertakenDialogComponent {
  private readonly dialog = inject<DialogRef<void>>(DialogRef);
  private readonly overtaken = inject<OvertakenStep>(DIALOG_DATA);

  private readonly status = computed(() => this.overtaken.order.fulfillmentStatus);
  protected readonly gone = computed(() => this.status() === 'Cancelled' || this.status() === 'Rejected');
  protected readonly heading = computed(() => whatHappened(this.overtaken.order));
  protected readonly detail = computed(() => {
    const left = this.gone() || this.status() === 'HandedOver' ? ' It has left the board.' : '';
    const outcome = this.gone() && this.overtaken.step === 'accept' ? 'nothing was accepted' : 'your tap changed nothing';
    return `It happened just before you tapped, so ${outcome}.${left}`;
  });

  protected close(): void {
    this.dialog.close();
  }
}

/** Names who did it only when the server says so. */
function whatHappened(order: OwnerOrderResponse): string {
  switch (order.fulfillmentStatus) {
    case 'Cancelled':
      if (order.cancelledBy === 'Customer') return `${order.customerFirstName} cancelled ${order.id}`;
      if (order.cancelledBy === 'Admin') return `The control room cancelled ${order.id}`;
      return `${order.id} was already cancelled`;
    case 'Rejected':
      return `${order.id} was already rejected`;
    case 'Accepted':
      return `${order.id} was already accepted`;
    case 'Preparing':
      return `${order.id} is already cooking`;
    case 'ReadyForPickup':
      return `${order.id} is already on the counter`;
    case 'HandedOver':
      return `${order.id} was already handed over`;
    case 'AwaitingRestaurant':
      return `${order.id} is waiting for an answer`;
  }
}
