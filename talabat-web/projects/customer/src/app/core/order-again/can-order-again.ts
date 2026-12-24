import { CancellationActor, CustomerOrderStatus } from '@talabat/api-customer';

/**
 * Whether the same order would make sense once more (specs/008, D18 and D32). After a refusal or a cancellation by
 * somebody else it would probably fail again, and a list doesn't say who cancelled.
 */
export function canOrderAgain(order: {
  readonly status: CustomerOrderStatus;
  readonly cancelledBy?: CancellationActor | null;
}): boolean {
  switch (order.status) {
    case CustomerOrderStatus.Delivered:
    case CustomerOrderStatus.DeliveryFailed:
      return true;
    case CustomerOrderStatus.Cancelled:
      return order.cancelledBy === CancellationActor.Customer;
    default:
      return false;
  }
}
