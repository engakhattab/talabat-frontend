import type { SignInCredentials } from '../../e2e/support/auth';
import {
  BlockedPreflightError,
  type ProvisionMetadata,
  type PublicSpaConfig,
  type RestaurantOwnerFixture,
} from '../../e2e/support/test-data';
import { IDENTITY_ORIGIN, OWNER_API_ORIGIN, OWNER_IDENTITY_CLIENT_ID } from './topology';

export interface OwnerCredentials {
  /** The test customer, who orders at the owner's kitchen. */
  readonly customer: SignInCredentials;
  readonly ownerPassword: string;
}

const REQUIRED_VARIABLES = ['E2E_CUSTOMER_EMAIL', 'E2E_CUSTOMER_PASSWORD', 'E2E_OWNER_PASSWORD'] as const;

/** The secrets of the suite, from the environment only; a missing one stops it by name, never by value. */
export function assertOwnerCredentials(
  env: Readonly<Record<string, string | undefined>> = process.env,
): OwnerCredentials {
  const missing = REQUIRED_VARIABLES.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new BlockedPreflightError(
      `blocked-preflight: ${missing.join(', ')} must be set for the Owner E2E suite; values are never printed`,
    );
  }
  return {
    customer: { email: env['E2E_CUSTOMER_EMAIL'] ?? '', password: env['E2E_CUSTOMER_PASSWORD'] ?? '' },
    ownerPassword: env['E2E_OWNER_PASSWORD'] ?? '',
  };
}

/** The test owner and the kitchen they own. `prepare` sets the password from `E2E_OWNER_PASSWORD`. */
export function ownerFixtureOf(metadata: ProvisionMetadata): RestaurantOwnerFixture {
  const owner: Partial<RestaurantOwnerFixture> | null = metadata.restaurantOwner ?? null;
  if (!owner || typeof owner.email !== 'string' || !Number.isInteger(owner.restaurantId)) {
    throw new BlockedPreflightError('blocked-preflight: prepare output lacks the test owner or their kitchen');
  }
  return owner as RestaurantOwnerFixture;
}

/** The :4500 app must talk to the loopback Identity and Owner API as the Owner client. */
export function assertOwnerSpaConfig(config: PublicSpaConfig): void {
  const expected = { identityAuthority: IDENTITY_ORIGIN, apiBaseUrl: OWNER_API_ORIGIN, clientId: OWNER_IDENTITY_CLIENT_ID };
  for (const key of ['identityAuthority', 'apiBaseUrl', 'clientId'] as const) {
    if (config[key] !== expected[key]) {
      throw new BlockedPreflightError(`blocked-preflight: Owner SPA ${key} ${config[key]} is not ${expected[key]}`);
    }
  }
  if (!config.scopes.split(/\s+/u).includes('owner.api')) {
    throw new BlockedPreflightError('blocked-preflight: Owner SPA scopes do not request owner.api');
  }
}
