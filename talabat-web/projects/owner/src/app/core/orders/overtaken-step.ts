import { OwnerOrderResponse } from '@talabat/api-owner';

import { KitchenStep } from './kitchen-step';

/** A step the server refused because somebody else had changed the order first, and the order as it is now (D23). */
export interface OvertakenStep {
  readonly step: KitchenStep;
  readonly order: OwnerOrderResponse;
}
