import { Injectable, inject } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';

import { PhoneStorage } from '../storage/phone-storage';
import { LastDelivery } from './last-delivery';

const STORAGE_KEY = 'talabat.delivery.last-delivery';

/**
 * The delivery this agent last saw as theirs and wasn't told the end of (specs/008 D25). When it disappears while they
 * look at another screen, or while the browser had closed the page, the Delivery screen can still say why.
 */
@Injectable({ providedIn: 'root' })
export class LastDeliveryStore {
  private readonly auth = inject(AuthStore);
  private readonly storage = inject(PhoneStorage);
  private last: (LastDelivery & { readonly agent: string }) | null = this.read();

  /** The one this agent has not heard the end of, if any. */
  forThisAgent(): LastDelivery | null {
    return this.last !== null && this.last.agent === this.auth.user()?.subject ? this.last : null;
  }

  remember({ id, orderId, restaurantName, status }: LastDelivery): void {
    const agent = this.auth.user()?.subject;
    if (agent === undefined) return;
    if (this.last?.agent === agent && this.last.id === id && this.last.status === status) return;
    this.last = { agent, id, orderId, restaurantName, status };
    this.storage.write(STORAGE_KEY, this.last);
  }

  forget(): void {
    this.last = null;
    this.storage.write(STORAGE_KEY, null);
  }

  private read(): (LastDelivery & { readonly agent: string }) | null {
    const { agent, id, orderId, restaurantName, status } = this.storage.read(STORAGE_KEY) ?? {};
    if (typeof agent !== 'string' || typeof id !== 'number' || typeof orderId !== 'number') return null;
    if (typeof restaurantName !== 'string' || !isActiveStatus(status)) return null;
    return { agent, id, orderId, restaurantName, status };
  }
}

function isActiveStatus(value: unknown): value is 'Assigned' | 'ArrivedAtRestaurant' | 'PickedUp' | 'OutForDelivery' {
  return value === 'Assigned' || value === 'ArrivedAtRestaurant' || value === 'PickedUp' || value === 'OutForDelivery';
}
