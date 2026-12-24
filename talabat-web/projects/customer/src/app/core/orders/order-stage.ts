import { CustomerOrderStatus, OrderTimelineDto } from '@talabat/api-customer';
import { OrderRingSegments, OrderRingState } from '@talabat/shared-ui';

export interface OrderStage {
  /** How many of the four segments the order has reached. */
  readonly segments: OrderRingSegments;
  readonly ring: OrderRingState;
  /** Nothing about the order changes any more, so nobody has to ask again. */
  readonly isOver: boolean;
}

interface StagedOrder {
  readonly status: CustomerOrderStatus;
  /** The order's own page has it, the list doesn't. Without it an ended order's ring stays empty (specs/008, D33). */
  readonly timeline?: OrderTimelineDto;
}

/** Where an order is, as the order ring and the stage line show it (DESIGN.md §5.1). */
export function orderStage({ status, timeline }: StagedOrder): OrderStage {
  switch (status) {
    case CustomerOrderStatus.Accepted:
      return { segments: 1, ring: 'active', isOver: false };
    case CustomerOrderStatus.Preparing:
      return { segments: 2, ring: 'active', isOver: false };
    case CustomerOrderStatus.ReadyForPickup:
      return { segments: 2, ring: 'ready', isOver: false };
    case CustomerOrderStatus.OnTheWay:
      return { segments: 3, ring: 'active', isOver: false };
    case CustomerOrderStatus.Delivered:
      return { segments: 4, ring: 'active', isOver: true };
    case CustomerOrderStatus.Rejected:
    case CustomerOrderStatus.Cancelled:
    case CustomerOrderStatus.DeliveryFailed:
      return { segments: reached(timeline), ring: 'ended', isOver: true };
    default:
      // Placed, and a status this version doesn't know: nothing is filled that nobody confirmed.
      return { segments: 0, ring: 'active', isOver: false };
  }
}

function reached(timeline: OrderTimelineDto | undefined): OrderRingSegments {
  if (timeline?.onTheWayAt) return 3;
  if (timeline?.readyAt || timeline?.preparingAt) return 2;
  return timeline?.acceptedAt ? 1 : 0;
}
