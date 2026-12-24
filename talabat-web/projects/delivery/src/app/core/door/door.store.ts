import { Injectable, inject, signal } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';

import { PhoneStorage } from '../storage/phone-storage';

const STORAGE_KEY = 'talabat.delivery.at-the-door';

interface Door {
  readonly agent: string;
  readonly deliveryId: number;
}

/**
 * "I'm at the door" (specs/008 D23) is known only on this phone: no API has it. It is kept outside the page's memory so
 * a reload at the door shows the cash again, and it counts for one delivery of one agent only.
 */
@Injectable({ providedIn: 'root' })
export class DoorStore {
  private readonly auth = inject(AuthStore);
  private readonly storage = inject(PhoneStorage);
  private readonly door = signal<Door | null>(this.read());

  isAt(deliveryId: number): boolean {
    const door = this.door();
    return door !== null && door.deliveryId === deliveryId && door.agent === this.auth.user()?.subject;
  }

  arrive(deliveryId: number): void {
    const agent = this.auth.user()?.subject;
    if (agent === undefined) return;
    this.door.set({ agent, deliveryId });
    this.storage.write(STORAGE_KEY, this.door());
  }

  leave(): void {
    this.door.set(null);
    this.storage.write(STORAGE_KEY, null);
  }

  private read(): Door | null {
    const { agent, deliveryId } = this.storage.read(STORAGE_KEY) ?? {};
    return typeof agent === 'string' && typeof deliveryId === 'number' ? { agent, deliveryId } : null;
  }
}
