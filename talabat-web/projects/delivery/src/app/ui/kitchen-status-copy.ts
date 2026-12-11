import { OrderFulfillmentStatus } from '@talabat/api-delivery';

/**
 * How far the restaurant's kitchen has got (*Order Fulfillment* status), in words an agent reads at a glance
 * (DESIGN.md §8.1: status is always written in words). It lives in the app's `ui` because the queue (T5) and the
 * active delivery's pickup gate (T6) both show it, and features never import each other. Display only: the backend
 * decides whether a pickup is allowed.
 */
export const KITCHEN_STATUS_COPY: Readonly<Record<OrderFulfillmentStatus, string>> = {
  AwaitingRestaurant: 'Waiting for the restaurant',
  Accepted: 'Restaurant accepted',
  Preparing: 'Kitchen is preparing',
  ReadyForPickup: 'Ready for pickup',
  HandedOver: 'Handed over',
  Rejected: 'Rejected by the restaurant',
  Cancelled: 'Cancelled',
};
