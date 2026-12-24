import { Injectable, computed, inject, linkedSignal } from '@angular/core';
import { AddressResponse } from '@talabat/api-customer';
import { AuthStore } from '@talabat/core-auth';

import { AppErrorCode, isAppError, isUnclear } from '../errors/app-error';
import { ProfileStore } from '../profile/profile.store';

/** A door as the customer writes it down. */
export interface Door {
  readonly street: string;
  readonly buildingNumber: string;
  readonly floor: string | null;
  readonly city: string;
}

/**
 * Where the next order goes: the default address, unless the customer chose another one for this order only
 * (specs/008, D8). The choice lives in memory and belongs to one customer and one order.
 */
@Injectable({ providedIn: 'root' })
export class DeliveryAddressStore {
  private readonly auth = inject(AuthStore);
  private readonly profile = inject(ProfileStore);

  private readonly customer = computed(() => (this.auth.isAuthenticated() ? (this.auth.user()?.subject ?? null) : null));
  /** Starts anew with every customer, so nobody's order goes to the door of the one before. */
  private readonly chosenId = linkedSignal<string | null, number | null>({ source: this.customer, computation: () => null });
  /** A save whose answer got lost: maybe the address is there, so the next try has to look first. */
  private mustLook = false;

  readonly addresses = computed(() => this.profile.profile()?.addresses ?? []);
  readonly selected = computed<AddressResponse | null>(() => {
    const addresses = this.addresses();
    return (
      addresses.find(({ id }) => id === this.chosenId()) ?? addresses.find(({ isDefault }) => isDefault) ?? addresses[0] ?? null
    );
  });

  /** Choosing the default is no choice of its own: the order goes to whatever is the default when it is sent. */
  choose(addressId: number): void {
    const isDefault = this.addresses().some(({ id, isDefault }) => id === addressId && isDefault);
    this.chosenId.set(isDefault ? null : addressId);
  }

  /** The order it was chosen for is over. */
  forgetChoice(): void {
    this.chosenId.set(null);
  }

  /** Keeps the phone number with the name and age the profile already has. Saying the same twice does no harm. */
  async savePhone(phoneNumber: string | null): Promise<void> {
    const profile = this.profile.profile();
    if (!profile || phoneNumber === profile.phoneNumber) return;
    await this.profile.updateProfile({ fullName: profile.fullName, age: profile.age, phoneNumber });
  }

  /** Saves a door and chooses it for this order. */
  async saveAndChoose(door: Door): Promise<void> {
    this.choose((await this.save(door)).id);
  }

  /** Saves a door, once: one that is there already stays as it is. Only the first one of a customer becomes the default. */
  async save(door: Door): Promise<AddressResponse> {
    if (this.mustLook) await this.profile.refresh();
    const saved = this.find(door) ?? (await this.send(door));
    this.mustLook = false;
    return saved;
  }

  private async send(door: Door): Promise<AddressResponse> {
    try {
      return await this.profile.addAddress({ ...door, makeDefault: this.addresses().length === 0 });
    } catch (error: unknown) {
      const isDuplicate = isAppError(error) && error.code === AppErrorCode.DuplicateAddress;
      if (!isDuplicate && !isUnclear(error)) throw error;

      // It may be there already, from this very request or from another device.
      this.mustLook = true;
      await this.profile.refresh();
      const saved = this.find(door);
      if (!saved) throw error;
      return saved;
    }
  }

  private find(door: Door): AddressResponse | undefined {
    return this.addresses().find((saved) => keyOf(saved) === keyOf(door));
  }
}

/** The server compares two doors like this too. */
function keyOf({ street, buildingNumber, floor, city }: Door): string {
  return JSON.stringify([street, buildingNumber, floor ?? '', city].map((part) => part.trim().toLowerCase()));
}
