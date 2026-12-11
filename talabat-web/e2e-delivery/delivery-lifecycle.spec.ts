import { expect, test, type Page, type TestInfo } from '@playwright/test';

import {
  attachFailureArtifacts,
  assertNoPersistedSensitiveState,
  NetworkAudit,
} from '../e2e/support/network-audit';
import { openTab, signInAsAgent } from './support/agent-session';
import { assertDeliveryBearerBoundary } from './support/bearer-boundary';
import {
  advanceOrder,
  assertDeliveryCredentials,
  prepareBase,
  prepareDelivery,
  restoreDelivery,
  type DeliveryCredentials,
  type DeliveryFixtures,
} from './support/provisioner';

/**
 * The Phase 5 gate suite (design D20, catalogue #67–#70) against the running backend: Identity, the Delivery API and
 * the Delivery app on :4300, with the backend provisioner's Delivery fixtures. The test agent can hold one active
 * delivery, so the scenarios run one after another, in this order, and `restore-delivery` always runs at the end.
 */
test.describe.configure({ mode: 'serial' });

let credentials: DeliveryCredentials;
let fixtures: DeliveryFixtures;
/** The delivery scenario #69 failed, for the history reason check (needs backend Talabat_API#63). */
let failedDeliveryId: number | undefined;

test.beforeAll(async () => {
  test.setTimeout(600_000);
  credentials = assertDeliveryCredentials();
  await prepareBase(credentials);
  fixtures = await prepareDelivery(credentials);
});

test.afterAll(async () => {
  test.setTimeout(300_000);
  if (credentials) await restoreDelivery(credentials);
});

/** Runs one scenario with the network audit (#70) and sanitized failure artifacts. */
async function audited(page: Page, testInfo: TestInfo, scenario: (audit: NetworkAudit) => Promise<void>) {
  const audit = new NetworkAudit(page);
  try {
    await signInAsAgent(page, fixtures.agent.email, credentials.agentPassword);
    await scenario(audit);
    assertDeliveryBearerBoundary(audit);
    await assertNoPersistedSensitiveState(page);
  } catch (error) {
    await attachFailureArtifacts(page, audit, testInfo);
    throw error;
  }
}

function queueCard(page: Page, deliveryId: number) {
  return page.getByTestId('queue').locator(`li[data-delivery-id="${deliveryId}"]`);
}

async function claim(page: Page, deliveryId: number): Promise<void> {
  await queueCard(page, deliveryId).getByRole('button', { name: 'Claim', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/active');
  await expect(page.getByTestId('step-heading')).toHaveText('On the way to the restaurant');
}

function primary(page: Page, label: string) {
  return page.getByTestId('primary-action').getByRole('button', { name: label, exact: true });
}

async function step(page: Page, label: string, nextHeading: string): Promise<void> {
  await primary(page, label).click();
  await expect(page.getByTestId('step-heading')).toHaveText(nextHeading);
}

function historyRecord(page: Page, deliveryId: number) {
  return page.getByTestId('history').locator(`li[data-delivery-id="${deliveryId}"]`);
}

test('#67 happy path on the notReady fixture: pickup waits for the kitchen', async ({ page }, testInfo) => {
  const { orderId, deliveryId } = fixtures.orders.notReady;
  await audited(page, testInfo, async () => {
    const availability = page.getByTestId('availability');
    await availability.getByRole('button', { name: 'Go offline', exact: true }).click();
    await expect(availability).toContainText('You are offline');
    await expect(queueCard(page, deliveryId).getByRole('button')).toHaveText('Go online to claim');
    await availability.getByRole('button', { name: 'Go online', exact: true }).click();
    await expect(availability).toContainText('You are online');

    await expect(queueCard(page, deliveryId)).toContainText('Restaurant accepted');
    await claim(page, deliveryId);

    await step(page, 'Arrived at restaurant', 'At the restaurant');
    await expect(primary(page, 'Picked up')).toBeDisabled();
    await expect(page.getByTestId('kitchen-status')).toContainText('Restaurant accepted');

    const advanced = await advanceOrder(orderId, 'ReadyForPickup', credentials);
    expect(advanced.status).toBe('ReadyForPickup');
    // No reload: the active delivery poll (activeDeliveryPollMs, 10 s) picks the kitchen change up.
    await expect(primary(page, 'Picked up')).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByTestId('kitchen-status')).toHaveCount(0);

    await step(page, 'Picked up', 'Picked up');
    await step(page, 'Out for delivery', 'On the way to the customer');
    await primary(page, 'Delivered').click();
    await page.waitForURL((url) => url.pathname === '/queue');
    await expect(page.getByTestId('queue-notice')).toHaveText('Delivered. You can claim your next delivery.');
    await expect(page.getByTestId('availability')).toContainText('You are online');

    await openTab(page, 'History', '/history');
    const record = historyRecord(page, deliveryId);
    await expect(record.getByTestId('record-status')).toHaveText('Delivered');
    await expect(record.getByTestId('delivered-at').locator('time')).toHaveCount(1);
  });
});

test('#68 release on the readyForPickup fixture puts the delivery back in the queue', async ({ page }, testInfo) => {
  const { deliveryId } = fixtures.orders.readyForPickup;
  await audited(page, testInfo, async () => {
    await expect(queueCard(page, deliveryId)).toContainText('Ready for pickup');
    await claim(page, deliveryId);

    await page.getByTestId('secondary-action').getByRole('button', { name: 'Release this delivery' }).click();
    const dialog = page.getByTestId('release-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Release', exact: true }).click();

    await page.waitForURL((url) => url.pathname === '/queue');
    await expect(page.getByTestId('queue-notice')).toHaveText('Released. The delivery is back in the queue for another agent.');
    await expect(queueCard(page, deliveryId)).toBeVisible();
    await expect(queueCard(page, deliveryId).getByRole('button', { name: 'Claim', exact: true })).toBeEnabled();
  });
});

test('#69 failure after pickup with a reason code, on healed fixtures', async ({ page }, testInfo) => {
  fixtures = await prepareDelivery(credentials);
  expect(fixtures.healed, 'prepare-delivery should heal the fixtures #67 and #68 touched').toBe(true);
  const { deliveryId } = fixtures.orders.readyForPickup;

  await audited(page, testInfo, async () => {
    await claim(page, deliveryId);
    await step(page, 'Arrived at restaurant', 'At the restaurant');
    await step(page, 'Picked up', 'Picked up');

    await page.getByTestId('secondary-action').getByRole('button', { name: 'Report a failure' }).click();
    const dialog = page.getByTestId('failure-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('radio', { name: 'Customer unreachable' }).check();
    await dialog.getByRole('button', { name: 'Report the failure', exact: true }).click();

    await page.waitForURL((url) => url.pathname === '/queue');
    await expect(page.getByTestId('queue-notice')).toHaveText('Failure reported. Operations will follow up on this order.');

    await openTab(page, 'History', '/history');
    await expect(historyRecord(page, deliveryId).getByTestId('record-status')).toHaveText('Delivery failed');
    failedDeliveryId = deliveryId;
  });
});

test('#69 the failed delivery shows its reason in history', async ({ page }, testInfo) => {
  // Backend Talabat_API#63 (merged) maps the delivery's FailureReasonCode into the history record.
  expect(failedDeliveryId, 'the failure scenario did not run').toBeDefined();
  await audited(page, testInfo, async () => {
    await openTab(page, 'History', '/history');
    await expect(historyRecord(page, failedDeliveryId ?? 0).getByTestId('record-reason')).toHaveText(
      'Reason: Customer unreachable',
    );
  });
});
