import { OwnerActiveOrderResponse, OwnerOrderResponse } from '@talabat/api-owner';
import { Observable, of, throwError } from 'rxjs';

import { OwnerError } from '../app/core/errors/owner-error';

/** 8:32 PM on the wall of the kitchen, as on the boards. The tests that count time start their clock here. */
export const NOW = new Date(2026, 11, 28, 20, 32, 0);
export const inSeconds = (seconds: number): string => new Date(NOW.getTime() + seconds * 1000).toISOString();

/** Order 41 of board 30 under any number: Salma waits for an answer, with eight minutes left. */
export function order(id: number, changes: Partial<OwnerActiveOrderResponse> = {}): OwnerActiveOrderResponse {
  return {
    id,
    restaurantId: 1,
    placedAt: inSeconds(-120),
    acceptanceDeadline: inSeconds(480),
    items: [
      { productId: 1, name: 'Mixed Grill Plate', quantity: 1, unitPrice: 185, lineTotal: 185 },
      { productId: 2, name: 'Chicken Shawarma', quantity: 2, unitPrice: 95, lineTotal: 190 },
    ],
    total: 375,
    fulfillmentStatus: 'AwaitingRestaurant',
    customerFirstName: 'Salma',
    deliveryStatus: null,
    deliveryAgentFirstName: null,
    ...changes,
  };
}

/** Order 41 as its own endpoint sends it. */
export const now41 = (changes: Partial<OwnerOrderResponse>): OwnerOrderResponse => ({
  ...order(41),
  cancelledBy: null,
  reasonCode: null,
  reasonNote: null,
  ...changes,
});

export const failure = (code: OwnerError['code'], isNetworkError = false): OwnerError => ({
  status: isNetworkError ? 0 : 409,
  code,
  title: 'Raw title',
  isNetworkError,
});
export const offline = (): Observable<never> => throwError(() => failure('Unknown', true));
export const conflict = (): Observable<never> =>
  throwError(() => failure('InvalidOrderFulfillmentStatusTransitionException'));

/** One answer per read, in order; the last one answers every read after it. */
export function reads(...answers: (OwnerActiveOrderResponse[] | (() => Observable<OwnerActiveOrderResponse[]>))[]) {
  let read = 0;
  return (): Observable<OwnerActiveOrderResponse[]> => {
    const answer = answers[Math.min(read++, answers.length - 1)] ?? [];
    return typeof answer === 'function' ? answer() : of(answer);
  };
}
