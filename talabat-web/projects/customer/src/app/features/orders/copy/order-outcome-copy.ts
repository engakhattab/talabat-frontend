import { CustomerOrderStatus, OrderSummaryDto } from '@talabat/api-customer';

/** The second half of a row under "Earlier": how many dishes came, or why none did. The order's page says more (D32). */
export function orderOutcomeCopy({ status, itemCount }: Pick<OrderSummaryDto, 'status' | 'itemCount'>): string {
  switch (status) {
    case CustomerOrderStatus.Cancelled:
      return 'cancelled';
    case CustomerOrderStatus.Rejected:
      return 'they couldn’t take it';
    case CustomerOrderStatus.DeliveryFailed:
      return 'it couldn’t be delivered';
    default:
      return itemCount === 1 ? '1 dish' : `${itemCount} dishes`;
  }
}
