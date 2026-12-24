import { CancellationActor, CustomerOrderStatus, OrderDetailResponse } from '@talabat/api-customer';
import { formatStageTime } from '@talabat/shared-util';

import { agentName } from '../../../core/orders/agent-name';
import { orderReasonCopy } from './order-reason-copy';

const UNKNOWN_REASON = 'Something got in the way this time.';

/** The line under the headline: what happens next, since when, or why it ended. `null` when nobody knows. */
export function orderDetailCopy(order: OrderDetailResponse): string | null {
  const { timeline } = order;

  switch (order.status) {
    case CustomerOrderStatus.Placed:
      return 'Waiting for them to say yes';
    case CustomerOrderStatus.Accepted:
      return 'They’ll start cooking soon';
    case CustomerOrderStatus.Preparing:
      return withTime('Since', timeline.preparingAt);
    case CustomerOrderStatus.ReadyForPickup:
      return order.deliveryAgentAssigned
        ? `Waiting for ${agentName(order) ?? 'your agent'} to collect it`
        : 'Waiting for an agent';
    case CustomerOrderStatus.OnTheWay:
      return withTime('Left the kitchen at', timeline.onTheWayAt);
    case CustomerOrderStatus.Delivered: {
      const brought = withTime(`${agentName(order) ?? 'Your agent'} brought it at`, timeline.deliveredAt);
      return brought && `${brought}.`;
    }
    case CustomerOrderStatus.Rejected:
    case CustomerOrderStatus.Cancelled:
    case CustomerOrderStatus.DeliveryFailed: {
      const reason = orderReasonCopy(order.reasonCode);
      // Whoever cancelled knows why.
      return reason ?? (order.cancelledBy === CancellationActor.Customer ? null : UNKNOWN_REASON);
    }
    default:
      return null;
  }
}

function withTime(words: string, value: string | null): string | null {
  const time = formatStageTime(value);
  return time && `${words} ${time}`;
}
