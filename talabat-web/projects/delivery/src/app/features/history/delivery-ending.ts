import { DeliveryHistoryResponse, DeliveryStatus } from '@talabat/api-delivery';
import { OrderRingSegments, OrderRingState } from '@talabat/shared-ui';

import { endingReason } from '../../ui/ending-reason';

interface DeliveryEnding {
  readonly words: string;
  /** A time to write after the words, as the API sent it. */
  readonly at: string | null;
  readonly filled: OrderRingSegments;
  readonly state: OrderRingState;
}

/** The deliveries still under way, in words. The ring shows only what the status itself proves. */
const UNDER_WAY: Readonly<Partial<Record<DeliveryStatus, { readonly words: string; readonly filled: OrderRingSegments }>>> = {
  Assigned: { words: 'On the way to the kitchen', filled: 1 },
  ArrivedAtRestaurant: { words: 'At the kitchen', filled: 1 },
  PickedUp: { words: 'You have the bag', filled: 2 },
  OutForDelivery: { words: 'On the way to the customer', filled: 3 },
};

/**
 * How a delivery ended, in words and as a ring. History doesn't say how far an order got before it ended early, so that
 * ring is empty (specs/008 D33).
 */
export function deliveryEnding(delivery: DeliveryHistoryResponse): DeliveryEnding {
  const reason = endingReason(delivery.reasonCode);
  switch (delivery.status) {
    case 'Delivered':
      return { words: 'Delivered', at: delivery.deliveredAt, filled: 4, state: 'active' };
    case 'Cancelled':
      return { words: reason ? `Cancelled: ${reason}` : 'Cancelled', at: null, filled: 0, state: 'ended' };
    case 'Failed':
      return { words: reason ? `Not delivered: ${reason}` : 'Not delivered', at: null, filled: 0, state: 'ended' };
    default:
      return { filled: 0, words: 'Look at Delivery', ...UNDER_WAY[delivery.status], at: null, state: 'active' };
  }
}
