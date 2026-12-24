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
  await queueCard(page, deliveryId).getByRole('button', { name: 'Take it', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/active');
  await expect(page.getByText('Collect it from')).toBeVisible();
}

function primary(page: Page, label: string | RegExp) {
  return page.getByTestId('primary-action').getByRole('button', { name: label, exact: typeof label === 'string' });
}

function heading(page: Page) {
  return page.getByRole('heading', { level: 1 });
}

async function arrive(page: Page): Promise<void> {
  await primary(page, /^I’m at /).click();
  await expect(heading(page)).toHaveText(/^(Ask for this bag|Your bag is ready)$/);
}

/** Drags the thumb along the track with a real pointer, as a finger does. `part` is how far of the way. */
async function drag(page: Page, label: string, part = 1): Promise<void> {
  const slide = primary(page, label);
  const grip = slide.locator('[data-slide-thumb]');
  const offset = async () => ((await grip.boundingBox())?.x ?? 0) - ((await slide.boundingBox())?.x ?? 0);
  // After half a drag the thumb is still on its way back.
  await expect.poll(offset).toBeLessThan(12);
  const track = await slide.boundingBox();
  const thumb = await grip.boundingBox();
  if (track === null || thumb === null) throw new Error(`no slide "${label}" on the screen`);
  const y = thumb.y + thumb.height / 2;
  const from = thumb.x + thumb.width / 2;
  await page.mouse.move(from, y);
  await page.mouse.down();
  await page.mouse.move(from + (track.width - thumb.width) * part, y, { steps: 12 });
  await page.mouse.up();
}

/** The commands this page sent about its delivery, in order. */
function recordCommands(page: Page): string[] {
  const sent: string[] = [];
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && path.includes('/deliveries/')) sent.push(path.split('/').at(-1) ?? '');
  });
  return sent;
}

function historyRecord(page: Page, deliveryId: number) {
  return page.getByTestId('history').locator(`li[data-delivery-id="${deliveryId}"]`);
}

test('#67 happy path on the notReady fixture: pickup waits for the kitchen', async ({ page }, testInfo) => {
  const { orderId, deliveryId } = fixtures.orders.notReady;
  await audited(page, testInfo, async () => {
    const sent = recordCommands(page);
    const availability = page.getByTestId('availability');
    const work = availability.getByRole('switch', { name: 'Take orders' });
    await work.click();
    await expect(availability).toContainText('You’re offline');
    await expect(work).not.toBeChecked();
    await expect(queueCard(page, deliveryId).getByRole('button')).toHaveText('Go online to take it');
    await work.click();
    await expect(availability).toContainText('You’re online');
    await expect(work).toBeChecked();

    await expect(queueCard(page, deliveryId)).toContainText('Not cooking yet');
    await expect(queueCard(page, deliveryId)).toContainText(/\d+ dish(es)?, collect EGP\s\d/);
    await claim(page, deliveryId);

    const map = new URL((await page.getByRole('link', { name: /Open the map/ }).getAttribute('href')) ?? '');
    expect(map.origin + map.pathname).toBe('https://www.google.com/maps/search/');
    expect([...map.searchParams.keys()].sort()).toEqual(['api', 'query']);
    expect(map.searchParams.get('query')).not.toMatch(/floor/i);

    await arrive(page);
    await expect(heading(page)).toHaveText('Ask for this bag');
    await expect(primary(page, 'Wait for the bag')).toBeDisabled();
    await expect(page.getByTestId('kitchen-status')).toContainText('Not cooking yet');
    await expect(page.getByTestId('bag')).toContainText(String(orderId));

    const advanced = await advanceOrder(orderId, 'ReadyForPickup', credentials);
    expect(advanced.status).toBe('ReadyForPickup');
    // No reload: the active delivery poll (activeDeliveryPollMs, 10 s) picks the kitchen change up.
    await expect(primary(page, 'I have the bag')).toBeEnabled({ timeout: 30_000 });
    await expect(page.getByTestId('kitchen-status')).toContainText('It’s ready');

    // Half a drag springs back and sends nothing; the whole way sends both commands.
    await drag(page, 'I have the bag', 0.5);
    await expect(heading(page)).toHaveText('Your bag is ready');
    await drag(page, 'I have the bag');
    await expect(page.getByText('Take it to')).toBeVisible();

    await primary(page, 'I’m at the door').click();
    await expect(page.getByTestId('cash')).toHaveText(/^[\d,]+(\.\d\d)?$/);
    await primary(page, 'Cash in, food out').press('Enter');
    await page.waitForURL((url) => url.pathname === '/queue');
    await expect(page.getByTestId('queue-notice')).toContainText(`#${orderId} is delivered`);
    await expect(page.getByTestId('availability')).toContainText('You’re online');
    expect(sent).toEqual([
      'assign',
      'arrived-at-restaurant',
      'picked-up',
      'out-for-delivery',
      'delivered',
    ]);

    await openTab(page, 'History', '/history');
    const record = historyRecord(page, deliveryId);
    await expect(record.getByTestId('record-status')).toContainText(/Delivered at \d/);
    await expect(record.getByTestId('record-status').locator('time')).toHaveCount(1);
  });
});

test('#68 release on the readyForPickup fixture puts the delivery back in the queue', async ({ page }, testInfo) => {
  const { orderId, deliveryId } = fixtures.orders.readyForPickup;
  await audited(page, testInfo, async () => {
    await expect(queueCard(page, deliveryId)).toContainText('Food is ready');
    await claim(page, deliveryId);

    await page.getByTestId('secondary-action').getByRole('button', { name: 'Give this order back' }).click();
    const dialog = page.getByTestId('release-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Give it back', exact: true }).click();

    await page.waitForURL((url) => url.pathname === '/queue');
    await expect(page.getByTestId('queue-notice')).toContainText(`You gave order #${orderId} back`);
    await expect(queueCard(page, deliveryId)).toBeVisible();
    await expect(queueCard(page, deliveryId).getByRole('button', { name: 'Take it', exact: true })).toBeEnabled();
  });
});

test('#69 failure after pickup with a reason code, on healed fixtures', async ({ page }, testInfo) => {
  fixtures = await prepareDelivery(credentials);
  expect(fixtures.healed, 'prepare-delivery should heal the fixtures #67 and #68 touched').toBe(true);
  const { orderId, deliveryId } = fixtures.orders.readyForPickup;

  await audited(page, testInfo, async () => {
    await claim(page, deliveryId);
    await arrive(page);
    // A tap asks once; the second tap is the answer. The trip starts with the pickup.
    await primary(page, 'I have the bag').click();
    await expect(heading(page)).toHaveText('Your bag is ready');
    await primary(page, /Tap again to confirm/).click();
    await expect(page.getByText('Take it to')).toBeVisible();

    await page.getByTestId('secondary-action').getByRole('button', { name: 'I can’t deliver this' }).click();
    const dialog = page.getByTestId('failure-dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('radio', { name: 'Nobody answers' }).check();
    await dialog.getByRole('button', { name: `End order #${orderId}`, exact: true }).click();

    await page.waitForURL((url) => url.pathname === '/queue');
    await expect(page.getByTestId('queue-notice')).toContainText(`Order #${orderId} is closed`);

    await openTab(page, 'History', '/history');
    await expect(historyRecord(page, deliveryId).getByTestId('record-status')).toContainText('Not delivered');
    failedDeliveryId = deliveryId;
  });
});

test('#69 the failed delivery shows its reason in history', async ({ page }, testInfo) => {
  // Backend Talabat_API#63 (merged) maps the delivery's FailureReasonCode into the history record.
  expect(failedDeliveryId, 'the failure scenario did not run').toBeDefined();
  await audited(page, testInfo, async () => {
    await openTab(page, 'History', '/history');
    await expect(historyRecord(page, failedDeliveryId ?? 0).getByTestId('record-status')).toHaveText(
      'Not delivered: nobody answered',
    );
  });
});
