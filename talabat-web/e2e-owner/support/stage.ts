import { expect, type Browser, type Page, type TestInfo } from '@playwright/test';

import { attachFailureArtifacts, assertNoPersistedSensitiveState, NetworkAudit } from '../../e2e/support/network-audit';
import { runProvisioner, type RestaurantOwnerFixture } from '../../e2e/support/test-data';
import { assertOwnerBearerBoundary } from './bearer-boundary';
import { clearOrder } from './board';
import { placeOrder } from './customer';
import { assertOwnerCredentials, ownerFixtureOf, type OwnerCredentials } from './fixtures';
import { openKitchen, readKitchen, restoreKitchen, type KitchenState } from './kitchen';
import { assertOnlyDeviceSettingsStored, openTab, signInToOwnerApp } from './owner-session';

interface Accounts {
  readonly credentials: OwnerCredentials;
  readonly owner: RestaurantOwnerFixture;
}

/** What a live spec works with, and what it has to put back. */
export interface Stage extends Accounts {
  readonly before: KitchenState;
  /** Every order the spec placed. */
  readonly placed: number[];
}

/** Changes nothing about the kitchen yet, so whoever holds the stage can always put it back. */
export async function setStage(browser: Browser): Promise<Stage> {
  const credentials = assertOwnerCredentials();
  const owner = ownerFixtureOf(await runProvisioner('prepare', credentials.customer));
  const accounts = { credentials, owner };
  return { ...accounts, before: await asOwner(browser, accounts, readKitchen), placed: [] };
}

/** The kitchen takes orders at any time of day. */
export async function openStage(browser: Browser, stage: Stage): Promise<void> {
  await asOwner(browser, stage, openKitchen);
}

/** Ends the orders that a failed test left, and puts the kitchen back as it was. */
export async function clearStage(browser: Browser, stage: Stage): Promise<void> {
  await asOwner(browser, stage, async (page) => {
    try {
      await openTab(page, 'Orders');
      // The board, or "All quiet": until one of them stands there, an order may seem to be gone.
      await expect(page.getByRole('main').getByRole('heading', { level: 2 }).first()).toBeVisible();
      for (const orderId of stage.placed) await clearOrder(page, orderId);
    } finally {
      await restoreKitchen(page, stage.before);
    }
  });
}

export async function orderAt(stage: Stage, customer: Page): Promise<number> {
  const orderId = await placeOrder(customer, stage.owner.restaurantId);
  stage.placed.push(orderId);
  return orderId;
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

async function asOwner<T>(browser: Browser, { credentials, owner }: Accounts, work: (page: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ ignoreHTTPSErrors: true });
  try {
    const page = await context.newPage();
    await signInToOwnerApp(page, owner.email, credentials.ownerPassword);
    return await work(page);
  } finally {
    await context.close();
  }
}
