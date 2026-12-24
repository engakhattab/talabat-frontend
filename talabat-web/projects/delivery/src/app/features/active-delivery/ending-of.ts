import { DeliveryHistoryResponse } from '@talabat/api-delivery';

import { LastDelivery } from '../../core/last-delivery/last-delivery';
import { capitalized } from '../../ui/capitalized';
import { endingReason } from '../../ui/ending-reason';
import { Ending } from './ending';

/**
 * Words the end of a delivery from its record in History (specs/008 D25). Without a record (it was given back, or
 * History didn't answer) it says only what is certain: never "cancelled" on a guess.
 */
export function endingOf(delivery: LastDelivery, record: DeliveryHistoryResponse | null): Ending {
  const order = `Order #${delivery.orderId}`;
  const reason = sentence(endingReason(record?.reasonCode ?? null));
  switch (record?.status) {
    case 'Cancelled':
      return {
        heading: `${order} was cancelled`,
        reason,
        advice:
          delivery.status === 'Assigned'
            ? `You don’t need to go to ${delivery.restaurantName}.`
            : `You don’t need to wait at ${delivery.restaurantName}.`,
      };
    case 'Failed':
      return { heading: `${order} is closed`, reason, advice: 'It wasn’t delivered.' };
    default:
      return { heading: `${order} isn’t with you any more`, reason: null, advice: 'You don’t need to do anything for it.' };
  }
}

function sentence(reason: string | null): string | null {
  return reason === null ? null : `${capitalized(reason)}.`;
}
