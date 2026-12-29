import { OwnerError } from '../errors/owner-error';
import { OvertakenStep } from './overtaken-step';

/** What became of a rejection or a cancellation. `error` is null when the app doesn't know the answer. */
export type RefusalOutcome =
  | { readonly kind: 'done' }
  | { readonly kind: 'overtaken'; readonly overtaken: OvertakenStep }
  | { readonly kind: 'failed'; readonly error: OwnerError | null };
