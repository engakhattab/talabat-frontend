import { type Browser, type Page, type TestInfo } from '@playwright/test';

import { attachFailureArtifacts, assertNoPersistedSensitiveState, NetworkAudit } from '../../e2e/support/network-audit';
import { runProvisioner, type RestaurantOwnerFixture } from '../../e2e/support/test-data';
import { assertOwnerBearerBoundary } from './bearer-boundary';
import { assertOwnerCredentials, ownerFixtureOf, type OwnerCredentials } from './fixtures';
import { openKitchen, restoreKitchen, type Hours } from './kitchen';
import { assertOnlyDeviceSettingsStored, signInToOwnerApp } from './owner-session';

/** What a live spec needs before its first test: the accounts, and a kitchen that takes orders at any time of day. */
export interface Stage {
  readonly credentials: OwnerCredentials;
  readonly owner: RestaurantOwnerFixture;
  readonly hoursBefore: Hours;
}

export async function setStage(browser: Browser): Promise<Stage> {
  const credentials = assertOwnerCredentials();
  const owner = ownerFixtureOf(await runProvisioner('prepare', credentials.customer));
  const hoursBefore = await asOwner(browser, credentials, owner, openKitchen);
  return { credentials, owner, hoursBefore };
}

/** Puts the kitchen back as it was, also after a failed test. */
export async function clearStage(browser: Browser, { credentials, owner, hoursBefore }: Stage): Promise<void> {
  await asOwner(browser, credentials, owner, (page) => restoreKitchen(page, hoursBefore));
}

/** Runs one scenario as the signed-in owner, with the network audit and sanitized failure artifacts. */
export async function audited(page: Page, testInfo: TestInfo, stage: Stage, scenario: () => Promise<void>): Promise<void> {
  const audit = new NetworkAudit(page);
  try {
    await signInToOwnerApp(page, stage.owner.email, stage.credentials.ownerPassword);
    await scenario();
    assertOwnerBearerBoundary(audit);
    await assertNoPersistedSensitiveState(page);
    await assertOnlyDeviceSettingsStored(page);
  } catch (error) {
    await attachFailureArtifacts(page, audit, testInfo);
    throw error;
  }
}

async function asOwner<T>(
  browser: Browser,
  credentials: OwnerCredentials,
  owner: RestaurantOwnerFixture,
  work: (page: Page) => Promise<T>,
): Promise<T> {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const page = await context.newPage();
    await signInToOwnerApp(page, owner.email, credentials.ownerPassword);
    return await work(page);
  } finally {
    await context.close();
  }
}
