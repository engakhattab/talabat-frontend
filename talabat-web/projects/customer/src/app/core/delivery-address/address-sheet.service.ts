import { Injectable, inject } from '@angular/core';
import { DialogService } from '@talabat/shared-ui';
import { firstValueFrom } from 'rxjs';

import { CartStore } from '../cart/cart.store';
import { injectWideLayout } from '../viewport/wide-layout';
import { DeliveryAddressStore } from './delivery-address.store';

/** Opens the question where to deliver. The tray and the header both ask it, and its file loads with the first ask. */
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
    if (this.isOpen || this.cart.locked()) return;

    this.isOpen = true;
    try {
      const { AddressSheetComponent } = await import('./address-sheet.component');
      const config = { ariaLabel: this.address.addresses().length > 0 ? 'Where to, this time?' : 'Where’s your door?' };
      const sheet = this.isWide()
        ? this.dialog.openModal(AddressSheetComponent, { ...config, maxWidth: '27rem' })
        : this.dialog.openSheet(AddressSheetComponent, config);
      await firstValueFrom(sheet.closed, { defaultValue: undefined });
    } finally {
      this.isOpen = false;
    }
  }
}
