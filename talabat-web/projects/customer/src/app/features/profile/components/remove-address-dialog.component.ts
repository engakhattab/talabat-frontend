import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { Component, inject } from '@angular/core';
import { ButtonComponent } from '@talabat/shared-ui';

import { doorOf, placeOf } from '../../../core/delivery-address/address-copy';
import { Door } from '../../../core/delivery-address/delivery-address.store';

/** Asks before an address goes, and says which one. */
@Component({
  selector: 'tal-remove-address-dialog',
  imports: [ButtonComponent],
  template: `
    <div class="px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] md:pt-6">
      <span class="mx-auto mb-4 block h-1.5 w-11 rounded-full bg-line md:hidden" aria-hidden="true"></span>
      <h2 tabindex="-1" class="tal-display text-[1.625rem] outline-none">Remove this address?</h2>
      <p class="mt-2 mb-0 break-words">
        <b class="block font-semibold"><bdi>{{ doorOf(door) }}</bdi></b>
        <span class="text-[0.8125rem] text-muted-ink"><bdi>{{ placeOf(door) }}</bdi></span>
      </p>
      <tal-button class="tal-button--fluid mt-5" size="lg" variant="destructive" (pressed)="close(true)">Remove it</tal-button>
      <tal-button class="tal-button--fluid mt-2" size="lg" variant="ghost" (pressed)="close(false)">Keep it</tal-button>
    </div>
  `,
})
export class RemoveAddressDialogComponent {
  private readonly dialogRef = inject<DialogRef<boolean>>(DialogRef);
  protected readonly door = inject<Door>(DIALOG_DATA);
  protected readonly doorOf = doorOf;
  protected readonly placeOf = placeOf;

  protected close(remove: boolean): void {
    this.dialogRef.close(remove);
  }
}
