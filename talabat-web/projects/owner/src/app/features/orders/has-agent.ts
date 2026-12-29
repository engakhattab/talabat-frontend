import { OwnerActiveOrderResponse } from '@talabat/api-owner';

/** A Delivery Agent has taken this order. */
export function hasAgent(order: OwnerActiveOrderResponse): boolean {
  return order.deliveryStatus !== null && order.deliveryStatus !== 'PendingAssignment';
}
