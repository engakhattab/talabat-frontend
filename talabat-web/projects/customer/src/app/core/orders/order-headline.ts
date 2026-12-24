import { CancellationActor, CustomerOrderStatus } from '@talabat/api-customer';

import { agentName } from './agent-name';

/** The first two fields are in the Orders list too. The others only the order's own page has. */
interface OrderToName {
  readonly status: CustomerOrderStatus;
  readonly restaurantName: string;
  readonly deliveryAgentFirstName?: string | null;
  readonly cancelledBy?: CancellationActor | null;
}

/** What is happening with an order, in one sentence (boards 62 to 64). Never a status name of the API. */
export function orderHeadline(order: OrderToName): string {
  const kitchen = order.restaurantName;
  const agent = agentName(order) ?? 'Your agent';

  switch (order.status) {
    case CustomerOrderStatus.Accepted:
      return `${kitchen} said yes!`;
    case CustomerOrderStatus.Preparing:
      return `${kitchen} is cooking your food`;
    case CustomerOrderStatus.ReadyForPickup:
      return 'Your food is ready';
    case CustomerOrderStatus.OnTheWay:
      return `${agent} is bringing your food`;
    case CustomerOrderStatus.Delivered:
      return 'Bel hana wel shefa!';
    case CustomerOrderStatus.Rejected:
      return `${kitchen} can’t take this order`;
    case CustomerOrderStatus.Cancelled:
      return cancelledHeadline(kitchen, order.cancelledBy);
    case CustomerOrderStatus.DeliveryFailed:
      return `${agent} couldn’t deliver your order`;
    default:
      // Placed. It is also true for a status this version doesn't know.
      return `${kitchen} has your order`;
  }
}

function cancelledHeadline(kitchen: string, cancelledBy: CancellationActor | null | undefined): string {
  switch (cancelledBy) {
    case CancellationActor.Customer:
      return 'You cancelled this order';
    case CancellationActor.Restaurant:
      return `${kitchen} had to cancel`;
    case CancellationActor.Admin:
      return 'Otlob had to cancel this order';
    default:
      return 'This order was cancelled';
  }
}
