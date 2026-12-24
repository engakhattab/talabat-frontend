import { CustomerOrderStatus, OrderDetailResponse } from '@talabat/api-customer';
import { StageLineStage } from '@talabat/shared-ui';
import { formatStageTime } from '@talabat/shared-util';

/** The four stages with the times the API sent (board 62). A stage the kitchen skipped has none. */
export function orderStageLine({ status, timeline }: OrderDetailResponse): readonly StageLineStage[] {
  const isReady = status === CustomerOrderStatus.ReadyForPickup;
  return [
    { label: 'Accepted', time: formatStageTime(timeline.acceptedAt) },
    isReady
      ? { label: 'Ready', time: formatStageTime(timeline.readyAt) }
      : { label: 'Cooking', time: formatStageTime(timeline.preparingAt) },
    { label: 'On the way', time: formatStageTime(timeline.onTheWayAt) },
    { label: 'At your door', time: formatStageTime(timeline.deliveredAt) },
  ];
}
