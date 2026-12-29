import { OwnerOrderResponse } from '@talabat/api-owner';
import { OrderRingSegments, OrderRingState, StatusChipTone } from '@talabat/shared-ui';

import { REASON_WORDS } from '../../core/orders/reason-words';

/** How a past order ended, in the list and in its window (boards 33, 38 and 39, specs/009 D29). */
interface PastOrderWords {
  readonly tag: string;
  readonly tone: StatusChipTone;
  /** The heading of the window. */
  readonly heading: string;
  readonly ring: { readonly filled: OrderRingSegments; readonly state: OrderRingState };
  /** Who took the bag, or why the order ended. */
  readonly detail: string | null;
  readonly reason: string | null;
  /** The agent of an order that ended before the Hand-over. */
  readonly agent: string | null;
}

const ENDED = { filled: 0, state: 'ended' } as const;

/** Names who ended it only when the server says so. */
export function pastOrderWords(order: OwnerOrderResponse): PastOrderWords {
  const reason = order.reasonCode && REASON_WORDS[order.reasonCode];
  if (order.fulfillmentStatus === 'HandedOver') {
    return { tag: 'Handed over', tone: 'success', detail: order.deliveryAgentFirstName, reason, agent: null, ...handedOver(order) };
  }
  const agent = order.deliveryAgentFirstName && `${order.deliveryAgentFirstName} had taken this order`;
  const ended = { tone: 'neutral', ring: ENDED, detail: reason, reason, agent } as const;
  // The server records nobody for a rejection. It is the kitchen's answer, also when the control room gives it for them.
  if (order.fulfillmentStatus === 'Rejected') return { ...ended, tag: 'You rejected it', heading: 'You rejected it' };
  switch (order.cancelledBy) {
    case 'Restaurant':
      return { ...ended, tag: 'You cancelled it', heading: 'You cancelled it' };
    case 'Customer':
      return { ...ended, tag: 'Customer cancelled', heading: `${order.customerFirstName} cancelled it` };
    case 'Admin':
      return { ...ended, tag: 'Control room cancelled', heading: 'The control room cancelled it' };
    case 'System':
    case null:
      return { ...ended, tag: 'Cancelled', heading: 'It was cancelled' };
  }
}

/** The Hand-over ends the kitchen's part, but the bag may still be on its way, or may not have arrived. */
function handedOver(order: OwnerOrderResponse): Pick<PastOrderWords, 'heading' | 'ring'> {
  const agent = order.deliveryAgentFirstName ?? 'your agent';
  switch (order.deliveryStatus) {
    case 'Delivered':
      return { heading: `Delivered by ${agent}`, ring: { filled: 4, state: 'active' } };
    case 'Failed':
      return {
        heading: `${order.deliveryAgentFirstName ?? 'Your agent'} couldn’t deliver it`,
        ring: { filled: 3, state: 'ended' },
      };
    default:
      return { heading: `Handed over to ${agent}`, ring: { filled: 3, state: 'active' } };
  }
}
