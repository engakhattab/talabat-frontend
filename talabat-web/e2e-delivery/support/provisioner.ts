import { spawn } from 'node:child_process';

import { BlockedPreflightError, resolveProvisionerContract } from '../../e2e/support/test-data';
import { DELIVERY_API_ORIGIN, DELIVERY_IDENTITY_CLIENT_ID, IDENTITY_ORIGIN } from './topology';

/**
 * The backend provisioner as the Delivery suite uses it (design D20; backend design 012). `prepare` creates the test
 * Customer, catalog, Admin and the approved, online test agent (whose password is `E2E_AGENT_PASSWORD`);
 * `prepare-delivery` returns two pristine fixture orders and heals anything a previous run touched; `advance-order`
 * moves an order's fulfillment; `restore-delivery` ends every fixture order and frees the agent.
 *
 * Every run goes through `dotnet run` on the Identity project, exactly like the Customer suite's provisioner helper.
 * Credentials only ever travel in the child's environment; no error message contains a value.
 */

export interface DeliveryFixtureOrder {
  readonly orderId: number;
  readonly deliveryId: number;
}

export interface DeliveryFixtures {
  readonly schemaVersion: 1;
  readonly operation: 'prepare-delivery';
  readonly healed: boolean;
  readonly agent: { readonly id: number; readonly email: string };
  readonly restaurant: { readonly id: number; readonly name: string };
  readonly orders: { readonly notReady: DeliveryFixtureOrder; readonly readyForPickup: DeliveryFixtureOrder };
}

export interface AdvanceResult {
  readonly version: 1;
  readonly operation: 'advance-order';
  readonly orderId: number;
  readonly target: string;
  readonly status: string;
  readonly deliveryStatus?: string;
}

export type AdvanceTarget = 'Accepted' | 'Preparing' | 'ReadyForPickup' | 'PickedUp' | 'OutForDelivery' | 'Delivered';

export interface DeliveryCredentials {
  readonly customerEmail: string;
  readonly customerPassword: string;
  readonly agentPassword: string;
}

const REQUIRED_VARIABLES = ['E2E_CUSTOMER_EMAIL', 'E2E_CUSTOMER_PASSWORD', 'E2E_AGENT_PASSWORD'] as const;

/** The three secrets the suite needs, from the environment only; a missing one stops it by name, never by value. */
export function assertDeliveryCredentials(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DeliveryCredentials {
  const missing = REQUIRED_VARIABLES.filter((name) => !env[name]);
  if (missing.length > 0) {
    throw new BlockedPreflightError(
      `blocked-preflight: ${missing.join(', ')} must be set for the Delivery E2E suite; values are never printed`,
    );
  }
  return {
    customerEmail: env['E2E_CUSTOMER_EMAIL'] ?? '',
    customerPassword: env['E2E_CUSTOMER_PASSWORD'] ?? '',
    agentPassword: env['E2E_AGENT_PASSWORD'] ?? '',
  };
}

export interface DeliverySpaConfig {
  readonly identityAuthority: string;
  readonly apiBaseUrl: string;
  readonly clientId: string;
  readonly scopes: string;
}

/** The :4300 app must talk to the loopback Identity and Delivery API as the Delivery client. */
export function assertDeliverySpaConfig(config: DeliverySpaConfig): void {
  if (config.identityAuthority !== IDENTITY_ORIGIN) {
    throw new BlockedPreflightError(
      `blocked-preflight: Delivery SPA identityAuthority ${config.identityAuthority} is not ${IDENTITY_ORIGIN}`,
    );
  }
  if (config.apiBaseUrl !== DELIVERY_API_ORIGIN) {
    throw new BlockedPreflightError(
      `blocked-preflight: Delivery SPA apiBaseUrl ${config.apiBaseUrl} is not ${DELIVERY_API_ORIGIN}`,
    );
  }
  if (config.clientId !== DELIVERY_IDENTITY_CLIENT_ID) {
    throw new BlockedPreflightError(
      `blocked-preflight: Delivery SPA clientId ${config.clientId} is not ${DELIVERY_IDENTITY_CLIENT_ID}`,
    );
  }
  if (!config.scopes.split(/\s+/u).includes('delivery.api')) {
    throw new BlockedPreflightError('blocked-preflight: Delivery SPA scopes do not request delivery.api');
  }
}

function lastJsonLine(stdout: string, operation: string): unknown {
  const line = stdout
    .split(/\r?\n/u)
    .map((candidate) => candidate.trim())
    .filter(Boolean)
    .reverse()
    .find((candidate) => candidate.startsWith('{') && candidate.endsWith('}'));
  if (!line) {
    throw new BlockedPreflightError(`blocked-preflight: provisioner '${operation}' produced no JSON metadata on stdout`);
  }
  try {
    return JSON.parse(line) as unknown;
  } catch {
    throw new BlockedPreflightError(`blocked-preflight: provisioner '${operation}' metadata was not valid JSON`);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isFixtureOrder(value: unknown): value is DeliveryFixtureOrder {
  return isRecord(value) && Number.isInteger(value['orderId']) && Number.isInteger(value['deliveryId']);
}

export function parseDeliveryFixtures(stdout: string): DeliveryFixtures {
  const data = lastJsonLine(stdout, 'prepare-delivery');
  if (!isRecord(data) || data['schemaVersion'] !== 1) {
    throw new BlockedPreflightError(
      'blocked-preflight: prepare-delivery schema version is not 1 (backend design 012 contract drift)',
    );
  }
  if (data['operation'] !== 'prepare-delivery') {
    throw new BlockedPreflightError('blocked-preflight: provisioner output is not a prepare-delivery result');
  }
  const orders = data['orders'];
  const restaurant = data['restaurant'];
  const agent = data['agent'];
  if (
    !isRecord(orders) ||
    !isFixtureOrder(orders['notReady']) ||
    !isFixtureOrder(orders['readyForPickup']) ||
    !isRecord(restaurant) ||
    typeof restaurant['name'] !== 'string' ||
    !isRecord(agent) ||
    typeof data['healed'] !== 'boolean'
  ) {
    throw new BlockedPreflightError(
      'blocked-preflight: prepare-delivery output lacks the agent, restaurant, healed flag or both fixture ids',
    );
  }
  return data as unknown as DeliveryFixtures;
}

export function parseAdvanceResult(stdout: string): AdvanceResult {
  const data = lastJsonLine(stdout, 'advance-order');
  if (
    !isRecord(data) ||
    data['version'] !== 1 ||
    data['operation'] !== 'advance-order' ||
    !Number.isInteger(data['orderId']) ||
    typeof data['status'] !== 'string'
  ) {
    throw new BlockedPreflightError('blocked-preflight: advance-order output does not match contract version 1');
  }
  return data as unknown as AdvanceResult;
}

async function runProvisioner(args: readonly string[], credentials: DeliveryCredentials): Promise<string> {
  const contract = resolveProvisionerContract();
  const operation = args[0] ?? 'unknown';
  const child = spawn(
    'dotnet',
    ['run', '--project', contract.projectPath, '--no-launch-profile', '--', '--e2e-provision', ...args, '--output', 'json'],
    {
      stdio: ['ignore', 'pipe', 'pipe'],
      env: {
        ...process.env,
        E2E_CUSTOMER_EMAIL: credentials.customerEmail,
        E2E_CUSTOMER_PASSWORD: credentials.customerPassword,
        E2E_AGENT_PASSWORD: credentials.agentPassword,
        E2E__Provisioning__Enabled: 'true',
        ASPNETCORE_ENVIRONMENT: 'Development',
      },
    },
  );
  const stdout: Buffer[] = [];
  const stderr: Buffer[] = [];
  child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk));
  child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk));
  const exitCode = await new Promise<number | null>((resolveExit) => child.on('close', resolveExit));
  if (exitCode !== 0) {
    // The provisioner writes only safe, coded messages to stderr ("E2E provisioning failed [code]: ...").
    const code = /\[([a-z_]+)\]/u.exec(Buffer.concat(stderr).toString('utf8'))?.[1] ?? 'no_code';
    throw new BlockedPreflightError(`blocked-preflight: provisioner '${operation}' exited ${exitCode} [${code}]`);
  }
  return Buffer.concat(stdout).toString('utf8');
}

/** `prepare`: the Customer-suite fixtures plus the approved, online test agent with `E2E_AGENT_PASSWORD`. */
export async function prepareBase(credentials: DeliveryCredentials): Promise<void> {
  await runProvisioner(['prepare'], credentials);
}

export async function prepareDelivery(credentials: DeliveryCredentials): Promise<DeliveryFixtures> {
  return parseDeliveryFixtures(await runProvisioner(['prepare-delivery'], credentials));
}

export async function advanceOrder(
  orderId: number,
  target: AdvanceTarget,
  credentials: DeliveryCredentials,
): Promise<AdvanceResult> {
  return parseAdvanceResult(
    await runProvisioner(['advance-order', '--order', String(orderId), '--to', target], credentials),
  );
}

export async function restoreDelivery(credentials: DeliveryCredentials): Promise<void> {
  await runProvisioner(['restore-delivery'], credentials);
}
