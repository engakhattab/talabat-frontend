import { Injectable } from '@angular/core';

/** Everything this app may keep on the device (specs/009 D9). Never a token or an order. */
type DeviceSetting = 'kitchen' | 'sound';

/**
 * What this device remembers over a reload. A browser may refuse storage (private mode, blocked, full); then nothing
 * outlives the page, and the app still works.
 */
@Injectable({ providedIn: 'root' })
export class DeviceStorage {
  /** The stored text, or null. The caller checks it, because anything can be in there. */
  read(setting: DeviceSetting): string | null {
    try {
      return localStorage.getItem(keyOf(setting));
    } catch {
      return null;
    }
  }

  /** Keeps the text, or forgets it when given null. */
  write(setting: DeviceSetting, value: string | null): void {
    try {
      if (value === null) localStorage.removeItem(keyOf(setting));
      else localStorage.setItem(keyOf(setting), value);
    } catch {
      // Nothing to do: the caller still holds it until the page is closed.
    }
  }
}

function keyOf(setting: DeviceSetting): string {
  return `talabat.owner.${setting}`;
}
