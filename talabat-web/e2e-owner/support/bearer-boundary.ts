import { type BearerBoundary, assertBearerBoundary, isWithinBoundary } from '../../e2e/support/bearer-boundary';
import type { NetworkAudit } from '../../e2e/support/network-audit';
import { OWNER_API_ORIGIN, OWNER_PROTECTED_PREFIX } from './topology';

const BOUNDARY: BearerBoundary = { origin: OWNER_API_ORIGIN, prefix: OWNER_PROTECTED_PREFIX };

/** True when a request may carry the owner's bearer token: the Owner API, under `/api/owner`. */
export function isAllowedBearerRequest(rawUrl: string): boolean {
  return isWithinBoundary(rawUrl, BOUNDARY);
}

export function assertOwnerBearerBoundary(audit: NetworkAudit): void {
  assertBearerBoundary(audit, BOUNDARY);
}
