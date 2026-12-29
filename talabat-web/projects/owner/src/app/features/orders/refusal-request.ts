import { OwnerActiveOrderResponse } from '@talabat/api-owner';

import { RefusalStep } from '../../core/orders/refusal-step';
import { RefusalDraft } from './refusal-draft';

/** What the window is opened for. */
export interface RefusalRequest {
  readonly order: OwnerActiveOrderResponse;
  readonly step: RefusalStep;
  /** Only when it opens again, because the person went to another page while the answer was on its way. */
  readonly resume?: { readonly draft: RefusalDraft; readonly problem: string | null; readonly askWhichDish: boolean };
}
