import { defineConfig } from '@playwright/test';

import { IDENTITY_ORIGIN, OWNER_API_ORIGIN, OWNER_SPA_URL } from './e2e-owner/support/topology';

/**
 * The Restaurant Owner app's Playwright configuration (specs/009, tests 42 to 46), built like the Delivery one:
 *
 * - `support`: browserless tests of the suite's own helpers. No backend needed; CI runs them on every push.
 * - `chromium`: the live gate suite against Identity, the Owner and Customer APIs, and the apps on :4500 and :4200.
 *   Manual only.
 */
function assertLoopbackTopology(): void {
  for (const origin of [IDENTITY_ORIGIN, OWNER_API_ORIGIN]) {
    const url = new URL(origin);
    if (url.protocol !== 'https:' || (url.hostname !== 'localhost' && url.hostname !== '127.0.0.1')) {
      throw new Error(`Owner E2E topology requires a loopback https origin; refusing ${origin}`);
    }
  }
  const spa = new URL(OWNER_SPA_URL);
  if (spa.protocol !== 'http:' || spa.hostname !== 'localhost') {
    throw new Error(`Owner E2E topology requires http://localhost for the SPA; got ${OWNER_SPA_URL}`);
  }
}

assertLoopbackTopology();

export default defineConfig({
  testDir: './e2e-owner',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: {
    timeout: 15_000,
  },
  reporter: [
    ['list'],
    ['html', { outputFolder: 'playwright-report/owner', open: 'never' }],
  ],
  outputDir: 'test-results/owner',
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
        baseURL: OWNER_SPA_URL,
        // A trace records what is typed and every token, and CI uploads its failures from a public repository.
        trace: process.env['CI'] ? 'off' : 'retain-on-failure',
        screenshot: 'only-on-failure',
        video: 'off',
        ignoreHTTPSErrors: true,
        // A step that can't be done fails soon, not at the end of the test.
        actionTimeout: 20_000,
        navigationTimeout: 30_000,
      },
    },
  ],
});
