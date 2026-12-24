import { OrderFulfillmentStatus } from '@talabat/api-delivery';
import { OrderRingSegments, OrderRingState } from '@talabat/shared-ui';

interface KitchenStage {
  /** The words beside the ring. */
  readonly label: string;
  readonly filled: OrderRingSegments;
  readonly state: OrderRingState;
}

const STAGES: Readonly<Record<OrderFulfillmentStatus, KitchenStage>> = {
  AwaitingRestaurant: { label: 'Waiting for the kitchen', filled: 0, state: 'active' },
  Accepted: { label: 'Not cooking yet', filled: 1, state: 'active' },
  Preparing: { label: 'Cooking', filled: 2, state: 'active' },
  ReadyForPickup: { label: 'Food is ready', filled: 2, state: 'ready' },
  HandedOver: { label: 'The kitchen gave the bag out', filled: 3, state: 'active' },
  Rejected: { label: 'The kitchen refused it', filled: 0, state: 'ended' },
  Cancelled: { label: 'Cancelled', filled: 0, state: 'ended' },
};

/** A status added to the backend later: say what to do, never the code. */
const UNKNOWN: KitchenStage = { label: 'Ask the kitchen', filled: 0, state: 'active' };

/**
 * How far the kitchen has got (*Order Fulfillment* status), as the order ring and words (DESIGN.md §5.1). The *Queue*
 * and the active delivery both show it, and features never import each other. Display only: the backend decides whether
 * a pickup is allowed.
 */
export function kitchenStage(status: OrderFulfillmentStatus): KitchenStage {
  return STAGES[status] ?? UNKNOWN;
}
