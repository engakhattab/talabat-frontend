import { DeliveryErrorCode } from '../errors/delivery-error-code';

/** What an Availability command ended with: `null` when the server accepted it, otherwise the typed error code. */
export type AvailabilityCommandOutcome = DeliveryErrorCode | null;
