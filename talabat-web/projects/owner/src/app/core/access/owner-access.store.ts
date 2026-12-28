import { Injectable, signal } from '@angular/core';

/**
 * Remembers that the server said this account has no kitchen: an empty restaurant list, or a `403` on any call
 * (specs/009 D8). It is known only after a request, so whoever gets the answer reports it here. It lasts until the page
 * reloads. The role in the token is the other half of the question: see `hasOwnerAccess`.
 */
@Injectable({ providedIn: 'root' })
export class OwnerAccessStore {
  private readonly refusedState = signal(false);
  readonly refused = this.refusedState.asReadonly();

  refuse(): void {
    this.refusedState.set(true);
  }
}
