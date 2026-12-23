import { Component, computed, inject } from '@angular/core';

import { CheckoutStore } from '../checkout.store';

@Component({
  selector: 'tal-address-selector',
  template: `
    <section
      class="rounded-tal-md border border-line bg-white p-4 shadow-tal-sm"
      aria-label="Delivery address"
    >
      <h2 class="text-sm font-semibold text-ink">Delivery address</h2>

      <fieldset class="mt-3 min-w-0 space-y-2">
        <legend class="sr-only">Choose a delivery address</legend>
        @for (address of addresses(); track address.id) {
          <label
            class="flex min-h-[42px] cursor-pointer items-center gap-3 rounded-tal-md border px-3 py-2 transition-colors"
            [class.border-action]="isSelected(address.id)"
            [class.bg-hibiscus-tint]="isSelected(address.id)"
            [class.border-line]="!isSelected(address.id)"
          >
            <input
              class="size-[20px] shrink-0 accent-action"
              type="radio"
              name="delivery-address"
              [value]="address.id"
              [checked]="isSelected(address.id)"
              [disabled]="isDisabled()"
              (change)="select(address)"
            />
            <span class="min-w-0 flex-1">
              <span class="flex items-center gap-2">
                <span class="truncate text-sm font-medium text-ink">
                  {{ address.street }}
                </span>
                @if (address.isDefault) {
                  <span
                    class="shrink-0 rounded-tal-md bg-hibiscus-tint px-1.5 py-0.5 text-xs font-medium text-action"
                  >
                    Default
                  </span>
                }
              </span>
              <span class="mt-0.5 block truncate text-xs text-muted-ink">
                Building {{ address.buildingNumber }}
                @if (address.floor !== null) {
                  · Floor {{ address.floor }}
                }
                · {{ address.city }}
              </span>
            </span>
          </label>
        }
      </fieldset>
    </section>
  `,
})
export class AddressSelectorComponent {
  protected readonly store = inject(CheckoutStore);

  protected readonly addresses = computed(() => this.store.addresses());
  protected readonly selectedAddressId = computed(() => this.store.selectedAddressId());
  protected readonly isDisabled = computed(() => this.store.isSubmitting());

  protected isSelected(addressId: number): boolean {
    return this.selectedAddressId() === addressId;
  }

  protected select(address: { readonly id: number }): void {
    this.store.selectAddress(address.id);
  }
}
