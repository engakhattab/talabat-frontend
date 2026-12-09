import { Injectable } from '@angular/core';

/**
 * One-shot hand-off between checkout and order details (spec D10, T8): checkout records the order it
 * just placed; the details page consumes it once to show the success moment. Holds an id only, never
 * order data, so the backend stays the source of truth.
 */
@Injectable({ providedIn: 'root' })
export class PlacedOrderNoticeStore {
  private pendingOrderId: number | null = null;

  record(orderId: number): void {
    this.pendingOrderId = orderId;
  }

  /** True once for the recorded order id, then false. */
  consume(orderId: number): boolean {
    if (this.pendingOrderId !== orderId) return false;
    this.pendingOrderId = null;
    return true;
  }
}
