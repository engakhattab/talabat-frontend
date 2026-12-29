import { defineConfig } from '@playwright/test';

import {
  DELIVERY_API_ORIGIN,
  DELIVERY_SPA_URL,
  IDENTITY_ORIGIN,
} from './e2e-delivery/support/topology';

/**
 * The Delivery Agent app's Playwright configuration (design D20), separate from the Customer one so neither suite
 * picks up the other's specs. Two projects:
 *
 * - `support`: browserless tests of the suite's own helpers (bearer boundary, provisioner output, credentials, SPA
 *   config). No backend needed; CI runs them on every push.
 * - `chromium`: the live gate suite against Identity, the Delivery API and the app on :4300. Manual only.
 */
function assertLoopbackTopology(): void {
  for (const origin of [IDENTITY_ORIGIN, DELIVERY_API_ORIGIN]) {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')) {
      throw new Error(`Delivery E2E topology requires a loopback https origin; refusing ${origin}`);
    }
  }
  const spa = new URL(DELIVERY_SPA_URL);
  if (spa.protocol !== 'http:' || spa.hostname !== 'localhost') {
    throw new Error(`Delivery E2E topology requires http://localhost for the SPA; got ${DELIVERY_SPA_URL}`);
  }
}

assertLoopbackTopology();

export default defineConfig({
  testDir: './e2e-delivery',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/delivery', open: 'never' }],
  ],
  outputDir: 'test-results/delivery',
  projects: [
    {
      name: 'support',
      testMatch: /support[\\/].*\.test\.ts$/u,
    },
    {
      name: 'chromium',
      testMatch: /.*\.spec\.ts$/u,
      use: {
        browserName: 'chromium',
        baseURL: DELIVERY_SPA_URL,
        // A trace records what is typed and every token, and CI uploads its failures from a public repository.
        trace: process.env['CI'] ? 'off' : 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'off',
        ignoreHTTPSErrors: true,
      },
    },
  ],
});
