import { Injectable } from '@angular/core';

/**
 * What this phone remembers over a reload, for facts no API has. Never a token or a customer's data: only the callers'
 * own small records. A browser may refuse storage (private mode, full); then nothing outlives the page.
 */
@Injectable({ providedIn: 'root' })
export class PhoneStorage {
  /** The stored record's fields, or null. The caller checks each field, because anything can be in there. */
  read(key: string): Readonly<Record<string, unknown>> | null {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
      return typeof value === 'object' && value !== null ? { ...value } : null;
    } catch {
      return null;
    }
  }

  /** Keeps the record, or forgets it when given null. */
  write(key: string, value: object | null): void {
    try {
      if (value === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Nothing to do: the caller still holds it until the page is closed.
    }
  }
}
