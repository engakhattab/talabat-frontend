import { expect, test } from '@playwright/test';

import { isAllowedBearerRequest } from './bearer-boundary';

/** The live network audit is only as strict as this predicate: the exact Owner API origin, on the `/api/owner` path. */
test.describe('Owner bearer boundary', () => {
  for (const url of [
    'https://localhost:7410/api/owner',
    'https://localhost:7410/api/owner/restaurants',
    'https://localhost:7410/api/owner/restaurants/1/orders/history?page=1',
  ]) {
    test(`allows ${url}`, () => {
      expect(isAllowedBearerRequest(url)).toBe(true);
    });
  }

  for (const url of [
    'https://localhost:7410/api/ownerx',
    'https://localhost:7410/health',
    'https://localhost:7237/connect/userinfo',
    'https://localhost:7056/api/owner/restaurants',
    'http://localhost:7410/api/owner/restaurants',
    'https://localhost:7411/api/owner/restaurants',
    'https://evil.test/api/owner/restaurants',
    'http://localhost:4500/api/owner/restaurants',
    'not a url',
  ]) {
    test(`refuses ${url}`, () => {
      expect(isAllowedBearerRequest(url)).toBe(false);
    });
  }
});
