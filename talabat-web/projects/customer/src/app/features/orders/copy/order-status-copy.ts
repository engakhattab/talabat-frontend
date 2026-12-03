import { CustomerOrderStatus } from '@talabat/api-customer';
import { StatusChipTone } from '@talabat/shared-ui';

interface OrderStatusCopy {
  readonly label: string;
  readonly tone: StatusChipTone;
  /** Position on the normal path (0 = Placed … 5 = Delivered); null for Rejected, Cancelled, DeliveryFailed. */
  readonly pathIndex: number | null;
  /** No further *Customer Order Status* change can happen (spec D13 polling stops). */
  readonly terminal: boolean;
}

/** Customer copy and presentation for every *Customer Order Status* (spec D14, `DESIGN.md` §2 chip colours). */
export const ORDER_STATUS_COPY: Readonly<Record<CustomerOrderStatus, OrderStatusCopy>> = {
  [CustomerOrderStatus.Placed]: { label: 'Placed', tone: 'warning', pathIndex: 0, terminal: false },
  [CustomerOrderStatus.Accepted]: { label: 'Accepted', tone: 'warning', pathIndex: 1, terminal: false },
  [CustomerOrderStatus.Preparing]: { label: 'Preparing', tone: 'warning', pathIndex: 2, terminal: false },
  [CustomerOrderStatus.ReadyForPickup]: {
    label: 'Ready for pickup',
    tone: 'warning',
    pathIndex: 3,
    terminal: false,
  },
  [CustomerOrderStatus.OnTheWay]: { label: 'On the way', tone: 'info', pathIndex: 4, terminal: false },
  [CustomerOrderStatus.Delivered]: { label: 'Delivered', tone: 'success', pathIndex: 5, terminal: true },
  [CustomerOrderStatus.Rejected]: { label: 'Rejected', tone: 'error', pathIndex: null, terminal: true },
  [CustomerOrderStatus.Cancelled]: { label: 'Cancelled', tone: 'error', pathIndex: null, terminal: true },
  [CustomerOrderStatus.DeliveryFailed]: {
    label: 'Delivery failed',
    tone: 'error',
    pathIndex: null,
    terminal: true,
  },
};
