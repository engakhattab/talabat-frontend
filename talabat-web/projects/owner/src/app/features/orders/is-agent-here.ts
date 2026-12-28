import { OwnerActiveOrderResponse } from '@talabat/api-owner';

/** The Delivery Agent waits at the counter for this order. */
export function isAgentHere(order: OwnerActiveOrderResponse): boolean {
  return order.deliveryStatus === 'ArrivedAtRestaurant';
}
