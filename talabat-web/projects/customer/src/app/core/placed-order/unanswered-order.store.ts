import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, fromEvent } from 'rxjs';

import { ProfileStore } from '../profile/profile.store';

/** One key for each customer, so nobody's question is overwritten by the order of somebody else. */
const KEY_PREFIX = 'talabat.unansweredOrder.';

/** When the unanswered order of each customer was sent, in milliseconds, by the customer's number. */
type Notes = ReadonlyMap<number, number>;

/**
 * An order that was sent and never answered: nobody knows whether the kitchen has it (specs/008, test 34). It is noted
 * before the request goes out and crossed out by a clear answer, so a reload in the middle counts as unanswered too.
 * The note outlives the tab, because a phone closes tabs, and the other open tabs hear of it, because they show the
 * same tray. It holds a customer's number and a time, and nothing else.
 */
@Injectable({ providedIn: 'root' })
export class UnansweredOrderStore {
  private readonly profile = inject(ProfileStore);
  private readonly notes = signal<Notes>(readNotes());

  /** When this customer's unanswered order was sent, or `null` when there is none. */
  readonly sentAt = computed(() => this.notes().get(this.profile.profile()?.id ?? 0) ?? null);
  /** Whether the customer has to look in their orders before anything may be sent again. */
  readonly exists = computed(() => this.sentAt() !== null);

  constructor() {
    fromEvent<StorageEvent>(window, 'storage')
      .pipe(
        // No key means that everything was cleared.
        filter(({ key }) => key === null || key.startsWith(KEY_PREFIX)),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.notes.set(readNotes()));
  }

  note(customerId: number): void {
    const sentAt = Date.now();
    this.notes.update((notes) => new Map(notes).set(customerId, sentAt));
    try {
      localStorage.setItem(KEY_PREFIX + customerId, String(sentAt));
    } catch {
      // Private mode or a full storage: the note lasts as long as the page.
    }
  }

  crossOut(customerId: number): void {
    this.notes.update((notes) => new Map([...notes].filter(([id]) => id !== customerId)));
    try {
      localStorage.removeItem(KEY_PREFIX + customerId);
    } catch {
      // Nothing was stored either.
    }
  }
}

function readNotes(): Notes {
  const notes = new Map<number, number>();
  try {
    for (const key of Object.keys(localStorage).filter((name) => name.startsWith(KEY_PREFIX))) {
      const customer = Number(key.slice(KEY_PREFIX.length));
      const sentAt = Number(localStorage.getItem(key));
      if (Number.isSafeInteger(customer) && customer > 0) notes.set(customer, Number.isFinite(sentAt) ? sentAt : 0);
    }
  } catch {
    // Without a storage there are no notes from before.
  }
  return notes;
}
