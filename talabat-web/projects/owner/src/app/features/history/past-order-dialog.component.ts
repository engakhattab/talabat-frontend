import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { OwnerOrderResponse } from '@talabat/api-owner';
import { OrderRingComponent } from '@talabat/shared-ui';
import { MoneyPipe } from '@talabat/shared-util';

import { IconComponent } from '../../ui/icon.component';
import { pastOrderWords } from './past-order-words';
import { placedAt } from './placed-at';

/** One past order (board 39, specs/009 D29): how it ended, its dishes and its total, all as the server sent them. */
@Component({
  selector: 'tal-past-order-dialog',
  imports: [IconComponent, MoneyPipe, OrderRingComponent],
  template: `
    <div class="tal-owner-dialog">
      <div class="flex items-center justify-between gap-3">
        <h2 class="tal-display m-0 text-2xl" tabindex="-1">Order {{ order.id }}</h2>
        <button type="button" class="tal-owner-close" aria-label="Close" (click)="dialog.close()"><tal-icon name="cross" /></button>
      </div>
      <div class="mb-3.5 mt-1 flex items-center gap-3">
        <tal-order-ring class="shrink-0" [filled]="words.ring.filled" [state]="words.ring.state" [size]="44" />
        <p class="m-0 min-w-0 wrap-anywhere">
          <span class="block text-[1.0625rem] font-semibold">{{ words.heading }}</span>
          <span class="block text-[0.8125rem] text-muted-ink">{{ order.customerFirstName }}, {{ placed }}</span>
          @if (words.agent; as agent) {
            <span class="block text-[0.8125rem] text-muted-ink">{{ agent }}</span>
          }
        </p>
      </div>
      @if (words.reason || order.reasonNote) {
        <div class="rounded-tal-lg bg-soft px-4 py-3 wrap-anywhere">
          @if (words.reason; as reason) {
            <p class="m-0 font-semibold">{{ reason }}</p>
          }
          @if (order.reasonNote; as note) {
            <p class="m-0 mt-0.5 whitespace-pre-line">{{ note }}</p>
            @if (noteIsHidden) {
              <p class="m-0 mt-1.5 text-[0.8125rem] text-muted-ink">{{ order.customerFirstName }} can’t see this note.</p>
            }
          }
        </div>
      } @else {
        <div class="border-t-[2.5px] border-dotted border-line"></div>
      }
      <ul class="grid gap-3 py-4">
        @for (item of order.items; track item.productId) {
          <li class="flex gap-3">
            <span class="min-w-5 font-bold">{{ item.quantity }}</span>
            <span class="min-w-0 flex-1 wrap-anywhere">{{ item.name }}</span>
            <span class="font-bold">{{ { amount: item.lineTotal, currency: 'EGP' } | talMoney }}</span>
          </li>
        }
      </ul>
      <p class="m-0 flex items-baseline justify-between gap-3 border-t border-line pt-3">
        <span class="text-[1.0625rem] font-semibold">Total</span>
        <span class="text-xl font-bold">{{ { amount: order.total, currency: 'EGP' } | talMoney }}</span>
      </p>
    </div>
  `,
})
export class PastOrderDialogComponent {
  protected readonly dialog = inject<DialogRef<void>>(DialogRef);
  protected readonly order = inject<OwnerOrderResponse>(DIALOG_DATA);

  protected readonly words = pastOrderWords(this.order);
  protected readonly placed = placedAt(this.order.placedAt, new Date()).replace(/^(Today|Yesterday)/, (day) => day.toLowerCase());
  /** A customer who wrote the note knows it. */
  protected readonly noteIsHidden = this.order.cancelledBy !== 'Customer';
}
