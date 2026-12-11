import { DeliveryStatus } from '@talabat/api-delivery';

/**
 * The delivery's current step in words an agent reads at a glance in sunlight (design user story 32, DESIGN.md §8.1:
 * status is always written in words, never the raw enum). It lives in the app's `ui` because the active delivery (T6)
 * and the history (T7) both show it, and features never import each other. Display only: the backend decides every
 * transition.
 */
export const DELIVERY_STATUS_COPY: Readonly<Record<DeliveryStatus, string>> = {
  PendingAssignment: 'Waiting for an agent',
  Assigned: 'On the way to the restaurant',
  ArrivedAtRestaurant: 'At the restaurant',
  PickedUp: 'Picked up',
  OutForDelivery: 'On the way to the customer',
  Delivered: 'Delivered',
  Cancelled: 'Cancelled',
  Failed: 'Delivery failed',
};
