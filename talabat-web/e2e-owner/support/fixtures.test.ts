import { expect, test } from '@playwright/test';

import type { ProvisionMetadata } from '../../e2e/support/test-data';
import { assertOwnerCredentials, assertOwnerSpaConfig, ownerFixtureOf } from './fixtures';

const env = {
  E2E_CUSTOMER_EMAIL: 'someone@e2e.test',
  E2E_CUSTOMER_PASSWORD: 'Secret-123',
  E2E_OWNER_PASSWORD: 'Secret-456',
};

test.describe('credentials', () => {
  test('returns the three values when all are set', () => {
    expect(assertOwnerCredentials(env)).toEqual({
      customer: { email: 'someone@e2e.test', password: 'Secret-123' },
      ownerPassword: 'Secret-456',
    });
  });

  test('names every missing variable and never prints a value', () => {
    let message = '';
    try {
      assertOwnerCredentials({ ...env, E2E_OWNER_PASSWORD: '' });
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/blocked-preflight.*E2E_OWNER_PASSWORD/u);
    expect(message).not.toContain('E2E_CUSTOMER_EMAIL');
    expect(message).not.toContain('someone@e2e.test');
    expect(message).not.toContain('Secret-123');
  });
});

test.describe('the owner in the `prepare` output', () => {
  const owner = { id: 11, email: 'e2e.owner@talabat.test', restaurantId: 1 };

  test('is read with the kitchen they own', () => {
    expect(ownerFixtureOf({ restaurantOwner: owner } as ProvisionMetadata)).toEqual(owner);
  });

  for (const [name, restaurantOwner] of [
    ['is missing', undefined],
    ['has no kitchen', { ...owner, restaurantId: undefined }],
    ['has no email', { ...owner, email: undefined }],
  ] as const) {
    test(`stops the suite when it ${name}`, () => {
      expect(() => ownerFixtureOf({ restaurantOwner } as unknown as ProvisionMetadata)).toThrow(/blocked-preflight/u);
    });
  }
});

test.describe('Owner SPA config', () => {
  const config = {
    identityAuthority: 'https://localhost:7237',
    apiBaseUrl: 'https://localhost:7410',
    clientId: 'talabat-owner-spa',
    scopes: 'openid profile roles owner.api offline_access',
  };

  test('accepts the committed local config', () => {
    expect(() => assertOwnerSpaConfig(config)).not.toThrow();
  });

  for (const change of [
    { identityAuthority: 'https://identity.example.com' },
    { apiBaseUrl: 'https://localhost:7225' },
    { clientId: 'talabat-delivery-spa' },
    { scopes: 'openid profile roles delivery.api' },
  ]) {
    test(`refuses ${JSON.stringify(change)}`, () => {
      expect(() => assertOwnerSpaConfig({ ...config, ...change })).toThrow(/blocked-preflight/u);
    });
  }
});
