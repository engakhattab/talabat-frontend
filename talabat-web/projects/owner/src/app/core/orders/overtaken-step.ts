import { OwnerOrderResponse } from '@talabat/api-owner';

import { OrderStep } from './order-step';

/** A step the server refused because somebody else had changed the order first, and the order as it is now (D23). */
export interface OvertakenStep {
  readonly step: OrderStep;
  readonly order: OwnerOrderResponse;
}
