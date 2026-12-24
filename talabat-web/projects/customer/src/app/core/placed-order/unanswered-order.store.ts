import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

import { CartStore } from '../cart/cart.store';
import { ProfileStore } from '../profile/profile.store';

const STORAGE_KEY = 'talabat.unansweredOrder';

/**
 * An order that was sent and never answered: nobody knows whether the kitchen has it (specs/008, test 34). It is noted
 * before the request goes out and crossed out by a clear answer, so a reload in the middle counts as unanswered too.
 * The note is the customer's number and nothing else, so it says nothing to anybody else who signs in here.
 */
@Injectable({ providedIn: 'root' })
export class UnansweredOrderStore {
  private readonly profile = inject(ProfileStore);
  private readonly noted = signal(readNote());

  /** Whether the customer has to look in their orders before anything may be sent again. */
  readonly exists = computed(() => {
    const customer = this.noted();
    return customer !== null && customer === this.profile.profile()?.id;
  });

  note(customerId: number): void {
    this.noted.set(customerId);
    try {
      sessionStorage.setItem(STORAGE_KEY, String(customerId));
    } catch {
      // Private mode or a full storage: the note lasts as long as the page.
    }
  }

  crossOut(): void {
    this.noted.set(null);
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing was stored either.
    }
  }
}

/**
 * Crosses the note out once the customer has opened their orders and the tray was read again after that: if the order
 * had arrived, the tray is empty now. The shell calls it once, so it watches every page. Call it in an injection context.
 */
export function settleUnansweredOrder(): void {
  const router = inject(Router);
  const order = inject(UnansweredOrderStore);
  const cart = inject(CartStore);
  const landed = toSignal(router.events.pipe(filter((event) => event instanceof NavigationEnd)));
  const looking = computed(() => /^\/orders(?:[/?#]|$)/.test(landed()?.urlAfterRedirects ?? ''));

  effect(() => {
    // While it is still being sent there is nothing to look for yet.
    if (!looking() || !order.exists() || cart.locked()) return;
    untracked(() => void cart.reload(true).then((isCurrent) => isCurrent && order.crossOut()));
  });
}

function readNote(): number | null {
  try {
    const customer = Number(sessionStorage.getItem(STORAGE_KEY));
    return Number.isSafeInteger(customer) && customer > 0 ? customer : null;
  } catch {
    return null;
  }
}
