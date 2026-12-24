import { CustomerOrderStatus } from '@talabat/api-customer';

interface OrderLook {
  /** The background, and the text colour where it isn't ink. */
  readonly surface: string;
  /** The colour of the tiles. On blue and green they are darker than the surface, so white text stays readable. */
  readonly tiles: string | null;
}

const WAITING: OrderLook = { surface: 'bg-soft', tiles: 'text-line/70' };
const COOKING: OrderLook = { surface: 'bg-saffron', tiles: 'text-canvas/20' };
const ENDED: OrderLook = { surface: 'tal-on-night', tiles: null };
const LOOKS: Readonly<Partial<Record<CustomerOrderStatus, OrderLook>>> = {
  [CustomerOrderStatus.Accepted]: { surface: 'bg-aubergine-tint', tiles: 'text-aubergine/12' },
  [CustomerOrderStatus.Preparing]: COOKING,
  [CustomerOrderStatus.ReadyForPickup]: COOKING,
  [CustomerOrderStatus.OnTheWay]: { surface: 'bg-nile text-canvas', tiles: 'text-nile-deep/30' },
  [CustomerOrderStatus.Delivered]: { surface: 'bg-mint text-canvas', tiles: null },
  [CustomerOrderStatus.Rejected]: ENDED,
  [CustomerOrderStatus.Cancelled]: ENDED,
  [CustomerOrderStatus.DeliveryFailed]: ENDED,
};

/** The colour of an order's stage, on its own page and on its card in the list (boards 62 to 64). */
export function orderLook(status: CustomerOrderStatus): OrderLook {
  return LOOKS[status] ?? WAITING;
}
