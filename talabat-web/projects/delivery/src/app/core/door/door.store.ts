import { Injectable, inject, signal } from '@angular/core';
import { AuthStore } from '@talabat/core-auth';

const STORAGE_KEY = 'otlob.delivery.at-the-door';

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
  private readonly door = signal<Door | null>(readDoor());

  isAt(deliveryId: number): boolean {
    const door = this.door();
    return door !== null && door.deliveryId === deliveryId && door.agent === this.auth.user()?.subject;
  }

  arrive(deliveryId: number): void {
    const agent = this.auth.user()?.subject;
    if (agent === undefined) return;
    this.door.set({ agent, deliveryId });
    write(JSON.stringify(this.door()));
  }

  leave(): void {
    this.door.set(null);
    write(null);
  }
}

/** A browser may refuse storage (private mode, full). Then the door is remembered until the page is closed. */
function write(value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // Nothing to do: the signal still holds it.
  }
}

function readDoor(): Door | null {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (typeof value !== 'object' || value === null || !('agent' in value) || !('deliveryId' in value)) return null;
    const { agent, deliveryId } = value;
    return typeof agent === 'string' && typeof deliveryId === 'number' ? { agent, deliveryId } : null;
  } catch {
    return null;
  }
}
