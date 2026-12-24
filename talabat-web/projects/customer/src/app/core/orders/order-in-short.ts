import { CustomerOrderStatus, OrderSummaryDto } from '@talabat/api-customer';

interface OrderInShort {
  /** "Cairo Grill is cooking". */
  readonly heading: string;
  /** What the heading leaves open: who comes for the food, or which kitchen it is from. */
  readonly detail: string | null;
}

/** An active order in few words, for the strip and the list (board 63). The list sends no agent's name. */
export function orderInShort(
  order: Pick<OrderSummaryDto, 'status' | 'restaurantName' | 'deliveryAgentAssigned'>,
): OrderInShort {
  const kitchen = order.restaurantName;
  switch (order.status) {
    case CustomerOrderStatus.Accepted:
      return { heading: `${kitchen} said yes`, detail: null };
    case CustomerOrderStatus.Preparing:
      return { heading: `${kitchen} is cooking`, detail: null };
    case CustomerOrderStatus.ReadyForPickup:
      // Nobody has to go to the kitchen (specs/008, D13).
      return {
        heading: 'Your food is ready',
        detail: order.deliveryAgentAssigned ? 'Waiting for your agent' : 'Waiting for an agent',
      };
    case CustomerOrderStatus.OnTheWay:
      return { heading: 'Your food is on its way', detail: `From ${kitchen}` };
    default:
      // Placed. It is also true for a status this version doesn't know.
      return { heading: `${kitchen} has your order`, detail: null };
  }
}
