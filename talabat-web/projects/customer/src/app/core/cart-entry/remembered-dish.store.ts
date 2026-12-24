import { Injectable } from '@angular/core';

/** The dish a guest chose before signing in. Three numbers and nothing else: no name, no price, nobody's data. */
export interface RememberedDish {
  readonly restaurantId: number;
  readonly productId: number;
  readonly quantity: number;
}

const STORAGE_KEY = 'talabat.rememberedDish';

/**
 * Keeps one dish across the trip to the sign-in page (specs/008, D7). Signing in loads the page anew, so memory isn't
 * enough; `sessionStorage` belongs to this tab and goes away with it. A browser that refuses storage only loses the
 * convenience.
 */
@Injectable({ providedIn: 'root' })
export class RememberedDishStore {
  remember({ restaurantId, productId, quantity }: RememberedDish): void {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ restaurantId, productId, quantity }));
    } catch {
      // Private mode or a full storage: the guest taps the dish again after signing in.
    }
  }

  peek(): RememberedDish | null {
    try {
      return readDish(JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? 'null'));
    } catch {
      return null;
    }
  }

  /** Hands the dish over and forgets it, so whatever happens next cannot send it twice. */
  take(): RememberedDish | null {
    const dish = this.peek();
    this.forget();
    return dish;
  }

  forget(): void {
    try {
      sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Nothing was stored either.
    }
  }
}

function readDish(value: unknown): RememberedDish | null {
  if (typeof value !== 'object' || value === null) return null;
  if (!('restaurantId' in value && 'productId' in value && 'quantity' in value)) return null;

  const { restaurantId, productId, quantity } = value;
  return isPositive(restaurantId) && isPositive(productId) && isPositive(quantity)
    ? { restaurantId, productId, quantity }
    : null;
}

function isPositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
