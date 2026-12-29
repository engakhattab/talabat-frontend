import { expect } from '@playwright/test';

import { type NetworkAudit, redactSensitiveUrl } from './network-audit';

/** The one place an app's bearer token may go: an exact API origin and a path prefix. */
export interface BearerBoundary {
  readonly origin: string;
  readonly prefix: string;
}

/**
 * True for the exact origin (scheme, host and port) and a path on the boundary: the prefix itself or below it, never
 * `/api/agentx` for `/api/agent`. This mirrors the app's interceptor rule (constitution) from the outside.
 */
export function isWithinBoundary(rawUrl: string, { origin, prefix }: BearerBoundary): boolean {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }
  return url.origin === origin && (url.pathname === prefix || url.pathname.startsWith(`${prefix}/`));
}

/** Every request that carried a bearer token stayed inside the boundary, and there was at least one. */
export function assertBearerBoundary(audit: NetworkAudit, boundary: BearerBoundary): void {
  const bearerRequests = audit.requests.filter((request) => request.hasBearer);
  expect(bearerRequests.length, 'the audit saw no authenticated request at all').toBeGreaterThan(0);
  const leaked = bearerRequests.filter((request) => !isWithinBoundary(request.url, boundary));
  expect(
    leaked.map((request) => redactSensitiveUrl(request.url)),
    `bearer token was attached outside ${boundary.origin}${boundary.prefix}`,
  ).toEqual([]);
}
