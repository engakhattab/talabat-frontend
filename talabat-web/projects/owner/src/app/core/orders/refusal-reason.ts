import { FulfillmentReasonCode } from '@talabat/api-owner';

/** Why a kitchen ends an order. The customer sees the code in words, and never the note. */
export interface RefusalReason {
  readonly reasonCode: FulfillmentReasonCode;
  readonly note: string | null;
}
