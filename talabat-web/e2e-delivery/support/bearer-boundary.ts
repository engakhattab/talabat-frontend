import { expect } from '@playwright/test';

import { type NetworkAudit, redactSensitiveUrl } from '../../e2e/support/network-audit';
import { DELIVERY_API_ORIGIN, DELIVERY_PROTECTED_PREFIX } from './topology';

/**
 * True when a request may carry the agent's bearer token: the exact Delivery API origin (scheme, host and port) and a
 * path on the `/api/agent` boundary (`/api/agent` itself or below `/api/agent/`, never `/api/agentx`). This mirrors
 * the app's interceptor rule (constitution: exact origin + path-boundary match) from the outside.
 */
export function isAllowedBearerRequest(rawUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  if (url.origin !== DELIVERY_API_ORIGIN) return false;
  return url.pathname === DELIVERY_PROTECTED_PREFIX || url.pathname.startsWith(`${DELIVERY_PROTECTED_PREFIX}/`);
}

/** Catalogue #70: every request that carried a bearer token went to the Delivery API under `/api/agent`. */
export function assertDeliveryBearerBoundary(audit: NetworkAudit): void {
  const bearerRequests = audit.requests.filter((request) => request.hasBearer);
  expect(bearerRequests.length, 'the audit saw no authenticated request at all').toBeGreaterThan(0);
  const leaked = bearerRequests.filter((request) => !isAllowedBearerRequest(request.url));
  expect(
    leaked.map((request) => redactSensitiveUrl(request.url)),
    'bearer token was attached outside the Delivery API /api/agent boundary',
  ).toEqual([]);
}
