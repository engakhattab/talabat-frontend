import { Injectable } from '@angular/core';

/**
 * One-shot hand-off between checkout and order details (spec D10, T8): checkout records the order it
 * just placed; the details page consumes it once to show the success moment.
 */
@Injectable({ providedIn: 'root' })
export class PlacedOrderNoticeStore {
  record(_orderId: number): void {
    // T8 red stub.
  }

  consume(_orderId: number): boolean {
    return false;
  }
}
