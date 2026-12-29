import { FulfillmentReasonCode } from '@talabat/api-owner';

/** What the person has filled in. Signal Forms writes into it. */
export interface RefusalDraft {
  reason: FulfillmentReasonCode | '';
  note: string;
}
