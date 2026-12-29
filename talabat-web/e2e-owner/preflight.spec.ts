import { expect, test, type APIRequestContext } from '@playwright/test';

import {
  E2E_CUSTOMER_API_HEALTH,
  E2E_SPA_URL,
  assertPublicSpaConfig,
  resolveProvisionerContract,
  type PublicSpaConfig,
} from '../e2e/support/test-data';
import { assertOwnerCredentials, assertOwnerSpaConfig } from './support/fixtures';
import { IDENTITY_DISCOVERY, OWNER_API_ORIGIN, OWNER_SPA_URL } from './support/topology';

async function fetchJson(request: APIRequestContext, url: string): Promise<unknown> {
  const response = await request.get(url);
  expect(response.ok(), `${url} did not respond with a 2xx status`).toBeTruthy();
  return response.json();
}

/** Stops the Owner suite early, with a named cause, when the stack or the secrets are not in place. */
test('Owner E2E topology preflight', async ({ request }) => {
  assertOwnerCredentials();
  resolveProvisionerContract();

  assertOwnerSpaConfig((await fetchJson(request, `${OWNER_SPA_URL}/assets/config.json`)) as PublicSpaConfig);
  assertPublicSpaConfig((await fetchJson(request, `${E2E_SPA_URL}/assets/config.json`)) as PublicSpaConfig);
  expect(await fetchJson(request, IDENTITY_DISCOVERY)).toHaveProperty('authorization_endpoint');

  const customerApi = await request.get(E2E_CUSTOMER_API_HEALTH);
  expect(customerApi.ok(), `${E2E_CUSTOMER_API_HEALTH} did not respond with a 2xx status`).toBeTruthy();
  // The Owner API has no health endpoint. A refusal without a token proves that it runs and is protected.
  expect((await request.get(`${OWNER_API_ORIGIN}/api/owner/restaurants`)).status()).toBe(401);
});
