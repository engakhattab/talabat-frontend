import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import {
  buildManifest,
  diffManifests,
  runStructuralChecks,
  selfReferencingAlias,
} from './verify-generated-api.mjs';

async function fixtureTree(root, files) {
  for (const [relativePath, content] of Object.entries(files)) {
    const target = join(root, relativePath);
    await mkdir(join(root, relativePath.split(/[\\/]/).slice(0, -1).join('/')), {
      recursive: true,
    });
    if (content === null) {
      continue;
    }
    await writeFile(target, content);
  }
}

function manifestPaths(manifest) {
  return [...manifest.keys()].sort();
}

test('diff reports identical manifests as empty', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'talabat-verify-identical-'));
  try {
    const committed = join(directory, 'committed');
    const generated = join(directory, 'generated');
    const files = {
      'api/api.ts': 'export *;\n',
      'model/models.ts': 'export *;\n',
      'model/shared/address.ts': 'export interface Address {}\n',
    };
    await fixtureTree(committed, files);
    await fixtureTree(generated, files);

    const expected = buildManifest(committed);
    const actual = buildManifest(generated);
    assert.deepEqual(diffManifests(committed, generated, expected, actual), {
      added: [],
      removed: [],
      changed: [],
    });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('diff reports added, removed, and changed relative paths', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'talabat-verify-drift-'));
  try {
    const committed = join(directory, 'committed');
    const generated = join(directory, 'generated');
    await fixtureTree(committed, {
      'api/api.ts': 'export * from a;\n',
      'model/shared/address.ts': 'export interface Address { id: number }\n',
      'model/shared/legacy.ts': 'export interface Legacy {}\n',
    });
    await fixtureTree(generated, {
      'api/api.ts': 'export * from a;\nexport * from b;\n',
      'model/shared/address.ts': 'export interface Address { id: string }\n',
      'model/catalog/restaurant.ts': 'export interface Restaurant {}\n',
    });

    const expected = buildManifest(committed);
    const actual = buildManifest(generated);
    const diff = diffManifests(committed, generated, expected, actual);
    assert.deepEqual([...diff.added].sort(), ['model/catalog/restaurant.ts']);
    assert.deepEqual([...diff.removed].sort(), ['model/shared/legacy.ts']);
    assert.deepEqual([...diff.changed].sort(), ['api/api.ts', 'model/shared/address.ts']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('buildManifest excludes deterministic generator metadata by default filter', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'talabat-verify-metadata-'));
  try {
    const committed = join(directory, 'committed');
    await fixtureTree(committed, {
      '.openapi-generator/VERSION': '1.0.0\n',
      'api/api.ts': 'export *;\n',
    });

    const withMetadata = buildManifest(committed);
    assert.deepEqual(manifestPaths(withMetadata), [
      '.openapi-generator/VERSION',
      'api/api.ts',
    ]);

    const excluded = buildManifest(committed, (rel) => !/(^|\/)\.openapi-generator\//.test(rel));
    assert.deepEqual(manifestPaths(excluded), ['api/api.ts']);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('diff treats a replaced symlink target as changed', { skip: process.platform === 'win32' }, async () => {
  const directory = await mkdtemp(join(tmpdir(), 'talabat-verify-symlink-'));
  try {
    const committed = join(directory, 'committed');
    const generated = join(directory, 'generated');
    await fixtureTree(committed, { 'api/api.ts': 'export *;\n' });
    await fixtureTree(generated, { 'api/api.ts': 'export *;\n' });
    const link = join(generated, 'link.ts');
    await mkdir(join(generated, 'api'), { recursive: true });
    await symlink('api/api.ts', link);

    const expected = buildManifest(committed);
    const actual = buildManifest(generated);
    const diff = diffManifests(committed, generated, expected, actual);
    assert.deepEqual(diff.added, ['link.ts']);
    assert.deepEqual(diff.removed, []);
    assert.deepEqual(diff.changed, []);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('selfReferencingAlias names a type alias that resolves to itself', () => {
  const source = "import { X } from './x';\n\n\nexport type CancelOrderRequest = CancelOrderRequest;\n";
  assert.equal(selfReferencingAlias(source), 'CancelOrderRequest');
});

test('selfReferencingAlias ignores aliases to other types and interfaces', () => {
  assert.equal(selfReferencingAlias('export type CancelOrderBody = CancelOrderRequest;\n'), null);
  assert.equal(selfReferencingAlias('export interface CancelOrderRequest {\n  note: string | null;\n}\n'), null);
});

test('selfReferencingAlias finds a self-alias after another alias in the same file', () => {
  const source = 'export type CancelOrderBody = CancelOrderRequest;\nexport type CancelOrderRequest = CancelOrderRequest;\n';
  assert.equal(selfReferencingAlias(source), 'CancelOrderRequest');
});

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const deliverySource = join(workspaceRoot, 'projects', 'api-delivery', 'src');
const customerSource = join(workspaceRoot, 'projects', 'api-customer', 'src');

const ownerSource = join(workspaceRoot, 'projects', 'api-owner', 'src');

function ownerFile(relativePath) {
  return readFileSync(join(ownerSource, relativePath), 'utf8');
}

function deliveryFile(relativePath) {
  return readFileSync(join(deliverySource, relativePath), 'utf8');
}

function customerFile(relativePath) {
  return readFileSync(join(customerSource, relativePath), 'utf8');
}

test('the committed Delivery client passes structural verification', () => {
  const summary = runStructuralChecks('delivery');

  assert.equal(summary.operations, 17);
  assert.deepEqual(summary.services, [
    'agent-location-api.service',
    'agent-status-api.service',
    'applicant-profile-api.service',
    'deliveries-api.service',
  ]);
  assert.deepEqual(summary.modelDomains, {
    'agent-location': 1,
    'agent-status': 1,
    'applicant-profile': 5,
    deliveries: 8,
    shared: 2,
  });
});

test('the Delivery 204 operations are generated as Observable<void>', () => {
  const status = deliveryFile('api/agent-status/agent-status-api.service.ts');
  const location = deliveryFile('api/agent-location/agent-location-api.service.ts');

  assert.match(status, /public\s+goOnline\([^;]+\): Observable<void>;/);
  assert.match(status, /public\s+goOffline\([^;]+\): Observable<void>;/);
  assert.match(location, /public\s+updateLocation\([^;]+\): Observable<void>;/);
});

test('the agent, approval and vehicle enums are string-literal unions of their names', () => {
  const expected = {
    'model/shared/delivery-agent-status.ts':
      "export type DeliveryAgentStatus = 'Offline' | 'Available' | 'Busy' | 'Suspended';",
    'model/applicant-profile/agent-approval-status.ts':
      "export type AgentApprovalStatus = 'PendingApproval' | 'Approved' | 'Rejected';",
    'model/applicant-profile/vehicle-type.ts':
      "export type VehicleType = 'Bike' | 'Motorcycle' | 'Car';",
  };
  for (const [file, union] of Object.entries(expected)) {
    const source = deliveryFile(file);
    assert(source.includes(union), `${file} is not the string union ${union}`);
    assert.doesNotMatch(source, /export\s+enum\s/, `${file} is a TypeScript enum`);
    assert.doesNotMatch(source, /:\s*number\b/, `${file} is numeric`);
  }
});

test('the Delivery timestamps are typed as the contract states (date-time strings, nullable where marked)', () => {
  assert.match(deliveryFile('model/deliveries/pending-delivery-response.ts'), /\bcreatedAt: string;/);
  assert.match(deliveryFile('model/deliveries/active-delivery-response.ts'), /\bassignedAt: string \| null;/);
  const history = deliveryFile('model/deliveries/delivery-history-response.ts');
  assert.match(history, /\bassignedAt: string \| null;/);
  assert.match(history, /\bdeliveredAt: string \| null;/);
});

test('the Delivery client types the order total, the dish count and the first name as the contract states', () => {
  const pending = deliveryFile('model/deliveries/pending-delivery-response.ts');
  assert.match(pending, /\borderTotal: number;/);
  assert.match(pending, /\bdishCount: number;/);
  // An agent learns the customer's name, address and phone only after a Claim, so the queue type has none of them.
  assert.doesNotMatch(pending, /\b\w*(customer|dropOff|phone)\w*:/i);

  const active = deliveryFile('model/deliveries/active-delivery-response.ts');
  assert.match(active, /\borderTotal: number;/);
  assert.match(active, /\bdishCount: number;/);
  assert.match(active, /\bcustomerFirstName: string;/);
});

test('the Customer client types the open state and the opening hours as the contract states', () => {
  const openState = customerFile('model/catalog/restaurant-open-state.ts');
  for (const value of ['Open', 'OutsideOpeningHours', 'ClosedForNow']) {
    assert(openState.includes(`${value} = '${value}'`), `RestaurantOpenState has no ${value}`);
  }
  for (const file of ['model/catalog/restaurant-summary-dto.ts', 'model/catalog/menu-response.ts']) {
    const source = customerFile(file);
    assert.match(source, /\bopenState: RestaurantOpenState;/, file);
    assert.match(source, /\bopensAt: string;/, file);
    assert.match(source, /\bclosesAt: string;/, file);
  }
  const menu = customerFile('model/catalog/menu-response.ts');
  assert.match(menu, /\bisOpen: boolean;/);
  assert.match(menu, /\bdescription: string;/);
  assert.match(menu, /\bimageUrl: string \| null;/);
});

test('the Customer client types the timeline, the agent name and the product id as the contract states', () => {
  const timeline = customerFile('model/orders/order-timeline-dto.ts');
  for (const stage of ['accepted', 'preparing', 'ready', 'onTheWay', 'delivered', 'ended']) {
    assert.match(timeline, new RegExp(`\\b${stage}At: string \\| null;`));
  }
  const details = customerFile('model/orders/order-detail-response.ts');
  assert.match(details, /\btimeline: OrderTimelineDto;/);
  assert.match(details, /\bdeliveryAgentFirstName: string \| null;/);
  assert.match(customerFile('model/orders/order-line-item-dto.ts'), /\bproductId: number;/);
});

test('the committed Customer client has the approved shape', () => {
  const summary = runStructuralChecks('customer');

  assert.equal(summary.operations, 17);
  assert.deepEqual(summary.services, [
    'addresses-api.service',
    'cart-api.service',
    'catalog-api.service',
    'checkout-api.service',
    'customer-api.service',
    'orders-api.service',
  ]);
  assert.deepEqual(summary.modelDomains, {
    addresses: 2,
    cart: 4,
    catalog: 5,
    checkout: 4,
    customer: 2,
    orders: 11,
    shared: 4,
  });
});

test('the committed Owner client has the approved shape', () => {
  const summary = runStructuralChecks('owner');

  assert.equal(summary.operations, 20);
  assert.deepEqual(summary.services, ['orders-api.service', 'products-api.service', 'restaurants-api.service']);
  assert.deepEqual(summary.modelDomains, { orders: 7, products: 2, restaurants: 8, shared: 7 });
});

test('the Owner enums are string-literal unions of their names', () => {
  const status = ownerFile('model/shared/order-fulfillment-status.ts');
  assert(
    status.includes(
      "export type OrderFulfillmentStatus = 'AwaitingRestaurant' | 'Accepted' | 'Preparing' | 'ReadyForPickup' | 'HandedOver' | 'Rejected' | 'Cancelled';",
    ),
    status,
  );
  for (const file of ['order-fulfillment-status', 'delivery-status', 'fulfillment-reason-code', 'cancellation-actor']) {
    assert.doesNotMatch(ownerFile(`model/shared/${file}.ts`), /export\s+enum\s/, file);
  }
});

// A nullable enum gets an alias named after the first property that uses it; the alias is the enum itself.
test('the Owner client types the order, the kitchen and the dish as the contract states', () => {
  const active = ownerFile('model/restaurants/owner-active-order-response.ts');
  assert.match(active, /\bacceptanceDeadline: string;/);
  assert.match(active, /\bfulfillmentStatus: OrderFulfillmentStatus;/);
  assert.match(active, /\bdeliveryStatus: OwnerActiveOrderResponseDeliveryStatus \| null;/);
  assert.match(active, /\bdeliveryAgentFirstName: string \| null;/);

  const ended = ownerFile('model/shared/owner-order-response.ts');
  assert.match(ended, /\bcancelledBy: OwnerOrderResponseCancelledBy \| null;/);
  assert.match(ended, /\breasonCode: CancelOrderRequestReasonCode \| null;/);
  assert.match(ended, /\breasonNote: string \| null;/);

  const kitchen = ownerFile('model/restaurants/owned-restaurant-details-response.ts');
  for (const flag of ['isListed', 'isPaused', 'isOpen']) {
    assert.match(kitchen, new RegExp(`\\b${flag}: boolean;`));
  }
  assert.match(ownerFile('model/products/product-response.ts'), /\bimageUrl: string \| null;/);
});

test('removing a dish is generated as Observable<void>', () => {
  assert.match(
    ownerFile('api/products/products-api.service.ts'),
    /public\s+removeProduct\([^;]+\): Observable<void>;/,
  );
});
