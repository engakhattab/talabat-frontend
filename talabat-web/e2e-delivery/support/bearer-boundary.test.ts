import { expect, test } from '@playwright/test';

import { isAllowedBearerRequest } from './bearer-boundary';

/**
 * The live network audit (catalogue #70) is only as strict as this predicate: the agent's bearer token may go to the
 * Delivery API origin under the `/api/agent` path boundary, and nowhere else (constitution: exact origin + path match).
 */
test.describe('Delivery bearer boundary', () => {
  for (const url of [
    'https://localhost:7225/api/agent',
    'https://localhost:7225/api/agent/status',
    'https://localhost:7225/api/agent/deliveries/42/pickup',
    'https://localhost:7225/api/agent/deliveries?page=1',
  ]) {
    test(`allows ${url}`, () => {
      expect(isAllowedBearerRequest(url)).toBe(true);
    });
  }

  for (const url of [
    'https://localhost:7225/api/agentx',
    'https://localhost:7225/api/agents/1',
    'https://localhost:7225/health',
    'https://localhost:7225/api/me/profile',
    'https://localhost:7237/connect/userinfo',
    'https://localhost:7237/api/agent/status',
    'https://localhost:7056/api/agent/status',
    'http://localhost:7225/api/agent/status',
    'https://localhost:7226/api/agent/status',
    'https://evil.test/api/agent/status',
    'http://localhost:4300/api/agent/status',
  ]) {
    test(`refuses ${url}`, () => {
      expect(isAllowedBearerRequest(url)).toBe(false);
    });
  }
});
