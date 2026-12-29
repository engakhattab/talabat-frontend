import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { OwnedRestaurantDetailsResponse } from '@talabat/api-owner';
import { ButtonComponent, PlateComponent } from '@talabat/shared-ui';
import { formatClockTime, formatDateTime } from '@talabat/shared-util';

import { kitchenState } from '../../ui/kitchen-state';

/** The new hours closed the kitchen (board 39, specs/009 D28). The server said so; the window only says it plainly. */
@Component({
  selector: 'tal-closed-now-dialog',
  imports: [ButtonComponent, PlateComponent],
  template: `
    <div class="tal-owner-dialog">
      <div class="flex items-center gap-4">
        <tal-plate [open]="false" [label]="words" labelHidden [size]="64" aria-hidden="true" />
        <div class="min-w-0">
          <h2 class="tal-display m-0 text-2xl" tabindex="-1">Saved. You’re closed now</h2>
          <p class="m-0 text-[0.8125rem] text-muted-ink">{{ words }}</p>
        </div>
      </div>
      <p class="mb-0 mt-4 max-w-96 text-muted-ink">
        @if (hours) {
          It’s {{ now }} and your new hours are {{ hours }}.
        }
        Orders already on the board carry on.
      </p>
      <div class="mt-5 flex flex-wrap gap-3">
        <tal-button class="tal-button--fluid min-w-32 flex-1" size="lg" (pressed)="dialog.close()">OK</tal-button>
        <tal-button class="tal-button--fluid min-w-32 flex-1" size="lg" variant="secondary" (pressed)="dialog.close('change')">Change hours</tal-button>
      </div>
    </div>
  `,
})
export class ClosedNowDialogComponent {
  protected readonly dialog = inject<DialogRef<'change'>>(DialogRef);
  private readonly kitchen = inject<OwnedRestaurantDetailsResponse>(DIALOG_DATA);

  protected readonly words = kitchenState(this.kitchen).words;
  protected readonly now = formatDateTime(new Date(), 'en-US', { timeStyle: 'short' });
  protected readonly hours = this.wordHours();

  private wordHours(): string | null {
    const opens = formatClockTime(this.kitchen.openingHours.opensAt);
    const closes = formatClockTime(this.kitchen.openingHours.closesAt);
    return opens && closes ? `${opens} to ${closes}` : null;
  }
}
