import { type BearerBoundary, assertBearerBoundary, isWithinBoundary } from '../../e2e/support/bearer-boundary';
import type { NetworkAudit } from '../../e2e/support/network-audit';
import { DELIVERY_API_ORIGIN, DELIVERY_PROTECTED_PREFIX } from './topology';

const BOUNDARY: BearerBoundary = { origin: DELIVERY_API_ORIGIN, prefix: DELIVERY_PROTECTED_PREFIX };

/** True when a request may carry the agent's bearer token: the Delivery API, under `/api/agent`. */
export function isAllowedBearerRequest(rawUrl: string): boolean {
  return isWithinBoundary(rawUrl, BOUNDARY);
}

/** Catalogue #70: every request that carried a bearer token went to the Delivery API under `/api/agent`. */
export function assertDeliveryBearerBoundary(audit: NetworkAudit): void {
  assertBearerBoundary(audit, BOUNDARY);
}
