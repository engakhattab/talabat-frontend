import { FulfillmentReasonCode } from '@talabat/api-owner';

import { OwnerError } from '../errors/owner-error';
import { OvertakenStep } from './overtaken-step';

/** The two ways a kitchen ends an order: before *Acceptance*, and after it until the *Hand-over* (specs/009 D21). */
export type RefusalStep = 'reject' | 'cancel';

export interface RefusalReason {
  readonly reasonCode: FulfillmentReasonCode;
  readonly note: string | null;
}

/** What became of it. `error` is null when the answer says nothing the app knows. */
export type RefusalOutcome =
  | { readonly kind: 'done' }
  | { readonly kind: 'overtaken'; readonly overtaken: OvertakenStep }
  | { readonly kind: 'failed'; readonly error: OwnerError | null };
