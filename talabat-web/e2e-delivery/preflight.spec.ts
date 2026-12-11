import { expect, test, type APIRequestContext } from '@playwright/test';

import { resolveProvisionerContract } from '../e2e/support/test-data';
import { assertDeliveryCredentials, assertDeliverySpaConfig, type DeliverySpaConfig } from './support/provisioner';
import { DELIVERY_API_HEALTH, DELIVERY_SPA_URL, IDENTITY_DISCOVERY } from './support/topology';

async function fetchJson(request: APIRequestContext, url: string): Promise<unknown> {
  const response = await request.get(url);
  expect(response.ok(), `${url} did not respond with a 2xx status`).toBeTruthy();
  return response.json();
}

/** Stops the Delivery suite early, with a named cause, when the stack or the secrets are not in place. */
test('Delivery E2E topology preflight', async ({ request }) => {
  assertDeliveryCredentials();
  resolveProvisionerContract();

  assertDeliverySpaConfig((await fetchJson(request, `${DELIVERY_SPA_URL}/assets/config.json`)) as DeliverySpaConfig);

  expect(await fetchJson(request, IDENTITY_DISCOVERY)).toHaveProperty('authorization_endpoint');

  const health = await request.get(DELIVERY_API_HEALTH);
  expect(health.ok(), `${DELIVERY_API_HEALTH} did not respond with a 2xx status`).toBeTruthy();
  expect(await health.text()).toBe('Healthy');
});
