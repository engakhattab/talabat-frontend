import { Injectable, inject } from '@angular/core';
import { DialogService } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { CartStore } from '../cart/cart.store';
import { injectWideLayout } from '../viewport/wide-layout';
import { DeliveryAddressStore, Door } from './delivery-address.store';

/** What the sheet is for: the door of this order, or one more saved address that no order goes to yet. */
export type AddressSheetPurpose = 'order' | 'address-book';

/** Opens the question where to deliver, or the form for one more address. Its file loads with the first ask. */
@Injectable({ providedIn: 'root' })
export class AddressSheetService {
  private readonly address = inject(DeliveryAddressStore);
  private readonly cart = inject(CartStore);
  private readonly dialog = inject(DialogService);
  private readonly isWide = injectWideLayout();

  private isOpen = false;

  /** Resolves when the question is gone, with or without an answer. */
  async open(): Promise<void> {
    // The door of an order that is on its way cannot change any more.
    if (this.cart.locked()) return;
    await this.show('order', this.address.addresses().length > 0 ? 'Where to, this time?' : 'Where’s your door?');
  }

  /** Resolves with the saved door, or with nothing. The order keeps the door it has. */
  addToAddressBook(): Promise<Door | undefined> {
    return this.show('address-book', 'Add an address');
  }

  private async show(purpose: AddressSheetPurpose, ariaLabel: string): Promise<Door | undefined> {
    if (this.isOpen) return undefined;

    this.isOpen = true;
    try {
      const { AddressSheetComponent } = await import('./address-sheet.component');
      const config = { ariaLabel, data: purpose };
      const sheet = this.isWide()
        ? this.dialog.openModal<Door, AddressSheetPurpose, InstanceType<typeof AddressSheetComponent>>(AddressSheetComponent, { ...config, maxWidth: '27rem' })
        : this.dialog.openSheet<Door, AddressSheetPurpose, InstanceType<typeof AddressSheetComponent>>(AddressSheetComponent, config);
      return await firstValueFrom(sheet.closed, { defaultValue: undefined });
    } finally {
      this.isOpen = false;
    }
  }
}
