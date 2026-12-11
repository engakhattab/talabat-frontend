import { expect, test } from '@playwright/test';

import {
  assertDeliveryCredentials,
  assertDeliverySpaConfig,
  parseAdvanceResult,
  parseDeliveryFixtures,
} from './provisioner';

/**
 * The provisioner's stdout is a backend contract (backend design 012): versioned JSON on the last line, ids only.
 * A drift must stop the suite with a `blocked-preflight` message, not surface later as a confusing UI failure.
 */
const fixturesLine = JSON.stringify({
  schemaVersion: 1,
  operation: 'prepare-delivery',
  healed: true,
  agent: { id: 31, email: 'e2e.agent@talabat.test' },
  restaurant: { id: 4, name: 'E2E Kitchen' },
  orders: {
    notReady: { orderId: 900, deliveryId: 700 },
    readyForPickup: { orderId: 901, deliveryId: 701 },
  },
});

test.describe('prepare-delivery output', () => {
  test('reads the fixtures from the last JSON line, after build noise', () => {
    const fixtures = parseDeliveryFixtures(`Building...\ninfo: started\n${fixturesLine}\n`);

    expect(fixtures.healed).toBe(true);
    expect(fixtures.orders.notReady).toEqual({ orderId: 900, deliveryId: 700 });
    expect(fixtures.orders.readyForPickup).toEqual({ orderId: 901, deliveryId: 701 });
    expect(fixtures.restaurant.name).toBe('E2E Kitchen');
  });

  test('refuses output with no JSON line', () => {
    expect(() => parseDeliveryFixtures('Build succeeded.\n')).toThrow(/blocked-preflight/);
  });

  test('refuses another schema version', () => {
    const line = JSON.stringify({ ...JSON.parse(fixturesLine), schemaVersion: 2 });
    expect(() => parseDeliveryFixtures(line)).toThrow(/blocked-preflight.*schema/i);
  });

  test('refuses another operation', () => {
    const line = JSON.stringify({ ...JSON.parse(fixturesLine), operation: 'restore-delivery' });
    expect(() => parseDeliveryFixtures(line)).toThrow(/blocked-preflight/);
  });

  test('refuses fixtures without both delivery ids', () => {
    const line = JSON.stringify({
      ...JSON.parse(fixturesLine),
      orders: { notReady: { orderId: 900 }, readyForPickup: { orderId: 901, deliveryId: 701 } },
    });
    expect(() => parseDeliveryFixtures(line)).toThrow(/blocked-preflight/);
  });
});

test.describe('advance-order output', () => {
  test('reads the order status the advancer reached', () => {
    const line = JSON.stringify({
      version: 1,
      operation: 'advance-order',
      environment: 'Development',
      orderId: 900,
      target: 'ReadyForPickup',
      status: 'ReadyForPickup',
      deliveryStatus: 'ArrivedAtRestaurant',
    });

    expect(parseAdvanceResult(line)).toMatchObject({ orderId: 900, status: 'ReadyForPickup' });
  });

  test('refuses another contract version', () => {
    const line = JSON.stringify({ version: 2, operation: 'advance-order', orderId: 900, status: 'Accepted' });
    expect(() => parseAdvanceResult(line)).toThrow(/blocked-preflight/);
  });
});

test.describe('credentials', () => {
  test('names every missing variable and never prints a value', () => {
    let message = '';
    try {
      assertDeliveryCredentials({ E2E_CUSTOMER_EMAIL: 'someone@e2e.test', E2E_CUSTOMER_PASSWORD: 'Secret-123' });
    } catch (error) {
      message = (error as Error).message;
    }

    expect(message).toMatch(/blocked-preflight/);
    expect(message).toContain('E2E_AGENT_PASSWORD');
    expect(message).not.toContain('E2E_CUSTOMER_EMAIL');
    expect(message).not.toContain('Secret-123');
    expect(message).not.toContain('someone@e2e.test');
  });

  test('returns the three values when all are set', () => {
    expect(
      assertDeliveryCredentials({
        E2E_CUSTOMER_EMAIL: 'c@e2e.test',
        E2E_CUSTOMER_PASSWORD: 'c-pass',
        E2E_AGENT_PASSWORD: 'a-pass',
      }),
    ).toEqual({ customerEmail: 'c@e2e.test', customerPassword: 'c-pass', agentPassword: 'a-pass' });
  });
});

test.describe('Delivery SPA config', () => {
  const config = {
    identityAuthority: 'https://localhost:7237',
    apiBaseUrl: 'https://localhost:7225',
    clientId: 'talabat-delivery-spa',
    scopes: 'openid profile roles delivery.api offline_access',
  };

  test('accepts the loopback Delivery topology', () => {
    expect(() => assertDeliverySpaConfig(config)).not.toThrow();
  });

  test('refuses the Customer API as the Delivery API', () => {
    expect(() => assertDeliverySpaConfig({ ...config, apiBaseUrl: 'https://localhost:7056' })).toThrow(
      /blocked-preflight/,
    );
  });

  test('refuses another Identity client', () => {
    expect(() => assertDeliverySpaConfig({ ...config, clientId: 'talabat-customer-spa' })).toThrow(/blocked-preflight/);
  });

  test('refuses a scope list without delivery.api', () => {
    expect(() => assertDeliverySpaConfig({ ...config, scopes: 'openid profile' })).toThrow(/blocked-preflight/);
  });
});
