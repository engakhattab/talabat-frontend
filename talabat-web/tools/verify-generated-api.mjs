import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { clientNames, clientTarget, generateClient } from './api-generator.mjs';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const commonSettings = {
  serviceSuffix: 'ApiService',
  providedInRoot: true,
  providedIn: 'root',
  useSingleRequestParameter: true,
  withInterfaces: false,
  supportsES6: true,
  fileNaming: 'kebab-case',
  enumPropertyNaming: 'PascalCase',
};

// What each committed client must look like. The numbers are the approved shape of the contract;
// a contract change that moves them is a deliberate review, not silent drift.
export const clientExpectations = Object.freeze({
  customer: {
    contract: 'customer-api.json',
    // Customer keeps TypeScript string enums; changing it would re-type every Customer feature.
    settings: { ...commonSettings, stringEnums: true, npmName: '@talabat/api-customer' },
    operations: 17,
    tags: ['Addresses', 'Cart', 'Catalog', 'Checkout', 'Customer', 'Orders'],
    domainCounts: {
      addresses: 2,
      cart: 4,
      catalog: 5,
      checkout: 4,
      customer: 2,
      orders: 11,
      shared: 4,
    },
    sharedModels: ['AddressDto', 'MoneyDto', 'ProblemDetails', 'ProfileResponse'],
  },
  delivery: {
    contract: 'delivery-api.json',
    // Delivery enums are string-literal unions (design catalogue 15, ADR-0002).
    settings: { ...commonSettings, stringEnums: false, npmName: '@talabat/api-delivery' },
    operations: 17,
    tags: ['AgentLocation', 'AgentStatus', 'ApplicantProfile', 'Deliveries'],
    domainCounts: {
      'agent-location': 1,
      'agent-status': 1,
      'applicant-profile': 5,
      deliveries: 8,
      shared: 2,
    },
    sharedModels: ['DeliveryAgentStatus', 'ProblemDetails'],
  },
  owner: {
    contract: 'owner-api.json',
    // Owner enums are string-literal unions, like Delivery (specs/009, Contract used).
    settings: { ...commonSettings, stringEnums: false, npmName: '@talabat/api-owner' },
    operations: 20,
    tags: ['Orders', 'Products', 'Restaurants'],
    domainCounts: {
      orders: 7,
      products: 2,
      restaurants: 8,
      shared: 7,
    },
    sharedModels: [
      'CancellationActor',
      'DeliveryStatus',
      'FulfillmentReasonCode',
      'OrderFulfillmentStatus',
      'OwnerOrderLineResponse',
      'OwnerOrderResponse',
      'ProblemDetails',
    ],
  },
});

function loadClient(name) {
  const target = clientTarget(name);
  const expectations = clientExpectations[name];
  return {
    target,
    expectations,
    sourceRoot: target.sourceRoot,
    contract: JSON.parse(
      readFileSync(resolve(workspaceRoot, 'openapi', expectations.contract), 'utf8'),
    ),
    config: JSON.parse(readFileSync(target.config, 'utf8')),
  };
}

export function selfReferencingAlias(source) {
  for (const match of source.matchAll(/export\s+type\s+(\w+)\s*=\s*(\w+)\s*;/g)) {
    if (match[1] === match[2]) {
      return match[1];
    }
  }
  return null;
}

function kebabCase(value) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
}

function walk(directory) {
  if (!existsSync(directory)) {
    return [];
  }
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) {
      return [{ path, symbolicLink: readlinkSync(path) }];
    }
    return entry.isDirectory() ? walk(path) : [{ path }];
  });
}

function resolveLocalReference(contract, reference) {
  if (!reference.startsWith('#/')) {
    return undefined;
  }

  return reference
    .slice(2)
    .split('/')
    .map((part) => part.replaceAll('~1', '/').replaceAll('~0', '~'))
    .reduce((value, part) => value?.[part], contract);
}

function collectSchemaReferences(contract, node, references, visitedComponentReferences = new Set()) {
  if (Array.isArray(node)) {
    for (const child of node) {
      collectSchemaReferences(contract, child, references, visitedComponentReferences);
    }
    return;
  }
  if (!node || typeof node !== 'object') {
    return;
  }

  const reference = node.$ref;
  if (typeof reference === 'string') {
    const schemaPrefix = '#/components/schemas/';
    if (reference.startsWith(schemaPrefix)) {
      references.add(
        reference.slice(schemaPrefix.length).replaceAll('~1', '/').replaceAll('~0', '~'),
      );
      return;
    }
    if (reference.startsWith('#/') && !visitedComponentReferences.has(reference)) {
      visitedComponentReferences.add(reference);
      collectSchemaReferences(
        contract,
        resolveLocalReference(contract, reference),
        references,
        visitedComponentReferences,
      );
    }
  }

  for (const [name, child] of Object.entries(node)) {
    if (name !== '$ref') {
      collectSchemaReferences(contract, child, references, visitedComponentReferences);
    }
  }
}

function transitiveSchemas(directSchemas, schemaDependencies) {
  const result = new Set();
  const pending = [...directSchemas];
  while (pending.length > 0) {
    const schemaName = pending.shift();
    if (!result.has(schemaName)) {
      result.add(schemaName);
      pending.push(...(schemaDependencies.get(schemaName) ?? []));
    }
  }
  return result;
}

function assertRelativeImportsResolve(file) {
  const content = readFileSync(file, 'utf8');
  const importPattern = /(?:from\s+|export\s+\*\s+from\s+)['"](\.[^'"]+)['"]/g;
  for (const match of content.matchAll(importPattern)) {
    const target = resolve(dirname(file), match[1]);
    assert(
      existsSync(`${target}.ts`) || existsSync(join(target, 'index.ts')),
      `${relative(workspaceRoot, file)} has unresolved import ${match[1]}`,
    );
  }
}

// Checks the committed source of one client against its contract and approved shape, and returns
// what it found so callers (and tests) can assert on it.
export function runStructuralChecks(name) {
  const { expectations, sourceRoot, contract, config } = loadClient(name);
  assert.equal(config.generatorName, 'talabat-typescript-angular');
  assert.equal(config.inputSpec, `openapi/${expectations.contract}`, 'Generator inputSpec changed');
  assert.equal(config.output, `projects/api-${name}/src`, 'Generator output folder changed');
  for (const [setting, value] of Object.entries(expectations.settings)) {
    assert.deepEqual(
      config.additionalProperties[setting],
      value,
      `Generator setting ${setting} changed`,
    );
  }

  const tags = contract.tags.map(({ name: tag }) => tag);
  assert.deepEqual([...tags].sort(), expectations.tags);

  const httpMethods = new Set(['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace']);
  const operations = Object.values(contract.paths).flatMap((pathItem) =>
    Object.entries(pathItem)
      .filter(([method, operation]) => httpMethods.has(method) && operation?.operationId)
      .map(([, operation]) => operation),
  );
  assert.equal(operations.length, expectations.operations, 'Operation count changed');

  const services = [];
  const apiBarrel = readFileSync(join(sourceRoot, 'api', 'api.ts'), 'utf8');
  for (const tag of tags) {
    const feature = kebabCase(tag);
    const serviceFile = `${feature}-api.service`;
    const servicePath = join(sourceRoot, 'api', feature, `${serviceFile}.ts`);
    assert(existsSync(servicePath), `Missing service ${relative(workspaceRoot, servicePath)}`);
    services.push(serviceFile);
    assert(
      apiBarrel.includes(`'./${feature}/${serviceFile}'`),
      `api.ts does not export ${serviceFile}`,
    );
    assert(
      !readFileSync(servicePath, 'utf8').includes(': any'),
      `${serviceFile}.ts contains ': any'`,
    );
  }

  const modelRoot = join(sourceRoot, 'model');
  const modelBarrel = readFileSync(join(modelRoot, 'models.ts'), 'utf8');
  const schemas = contract.components.schemas;
  const schemaDependencies = new Map();
  const tagsBySchema = new Map(Object.keys(schemas).map((schemaName) => [schemaName, new Set()]));
  for (const [schemaName, schema] of Object.entries(schemas)) {
    const dependencies = new Set();
    collectSchemaReferences(contract, schema, dependencies);
    schemaDependencies.set(schemaName, dependencies);
  }

  for (const pathItem of Object.values(contract.paths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!httpMethods.has(method) || !operation || typeof operation !== 'object') {
        continue;
      }
      const directSchemas = new Set();
      collectSchemaReferences(contract, operation, directSchemas);
      collectSchemaReferences(contract, pathItem.parameters, directSchemas);
      for (const schemaName of transitiveSchemas(directSchemas, schemaDependencies)) {
        if (tagsBySchema.has(schemaName)) {
          for (const tag of operation.tags ?? []) {
            tagsBySchema.get(schemaName).add(tag);
          }
        }
      }
    }
  }

  const expectedDomainBySchema = new Map();
  for (const [schemaName, referencingTags] of tagsBySchema) {
    assert(referencingTags.size > 0, `${schemaName} is not referenced by a tagged operation`);
    expectedDomainBySchema.set(
      schemaName,
      referencingTags.size === 1 ? kebabCase([...referencingTags][0]) : 'shared',
    );
  }

  const approvedDomainCounts = expectations.domainCounts;
  const actualDomainCounts = Object.fromEntries(
    Object.keys(approvedDomainCounts).map((domain) => [
      domain,
      [...expectedDomainBySchema.values()].filter((value) => value === domain).length,
    ]),
  );
  assert.deepEqual(actualDomainCounts, approvedDomainCounts, 'Model domain counts changed');
  assert.deepEqual(
    [...expectedDomainBySchema]
      .filter(([, domain]) => domain === 'shared')
      .map(([schemaName]) => schemaName)
      .sort(),
    expectations.sharedModels,
    'Approved shared model mapping changed',
  );

  const modelEntries = readdirSync(modelRoot, { withFileTypes: true });
  const generatedModelDomains = modelEntries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  assert.deepEqual(
    generatedModelDomains,
    Object.keys(approvedDomainCounts).sort(),
    'Generated model domains do not match the approved mapping',
  );
  for (const entry of modelEntries) {
    if (!entry.isDirectory()) {
      assert.equal(entry.name, 'models.ts', `Unexpected flat model file ${entry.name}`);
      continue;
    }
    const domainPath = join(modelRoot, entry.name);
    const domainEntries = readdirSync(domainPath, { withFileTypes: true });
    assert(
      domainEntries.every((domainEntry) => domainEntry.isFile()),
      `Model domain ${entry.name} contains a per-model directory`,
    );
  }

  const generatedModelPaths = [];
  for (const [schemaName, domain] of expectedDomainBySchema) {
    const modelFile = kebabCase(schemaName);
    const modelPath = join(modelRoot, domain, `${modelFile}.ts`);
    assert(existsSync(modelPath), `Missing model ${relative(workspaceRoot, modelPath)}`);
    generatedModelPaths.push(modelPath);
    assert(
      modelBarrel.includes(`'./${domain}/${modelFile}'`),
      `models.ts does not export ${domain}/${modelFile}`,
    );
  }
  assert.equal(
    new Set(generatedModelPaths).size,
    Object.keys(schemas).length,
    'A schema was duplicated across model domains',
  );

  const noContentOperations = [];
  for (const pathItem of Object.values(contract.paths)) {
    for (const operation of Object.values(pathItem)) {
      if (
        operation &&
        typeof operation === 'object' &&
        operation.operationId &&
        operation.responses?.['204']
      ) {
        noContentOperations.push(operation);
      }
    }
  }
  assert(noContentOperations.length > 0, 'Fixture contract has no 204 operations');
  for (const operation of noContentOperations) {
    const tag = kebabCase(operation.tags[0]);
    const method = operation.operationId[0].toLowerCase() + operation.operationId.slice(1);
    const service = readFileSync(join(sourceRoot, 'api', tag, `${tag}-api.service.ts`), 'utf8');
    assert(
      new RegExp(`public\\s+${method}\\([^;]+\\): Observable<void>;`).test(service),
      `${operation.operationId} is not generated as Observable<void>`,
    );
  }

  const typescriptFiles = walk(sourceRoot)
    .map(({ path }) => path)
    .filter((file) => extname(file) === '.ts');
  for (const file of typescriptFiles) {
    assertRelativeImportsResolve(file);
    const alias = selfReferencingAlias(readFileSync(file, 'utf8'));
    assert.equal(alias, null, `${relative(workspaceRoot, file)} aliases ${alias} to itself`);
  }

  if (expectations.settings.stringEnums === false) {
    for (const [schemaName, schema] of Object.entries(schemas)) {
      if (!Array.isArray(schema.enum)) {
        continue;
      }
      const values = schema.enum.filter((value) => value !== null);
      const domain = expectedDomainBySchema.get(schemaName);
      const source = readFileSync(join(modelRoot, domain, `${kebabCase(schemaName)}.ts`), 'utf8');
      const union = values.map((value) => `'${value}'`).join(' | ');
      assert(
        source.includes(`export type ${schemaName} = ${union};`),
        `${schemaName} is not the string-literal union ${union}`,
      );
      assert(!/export\s+enum\s/.test(source), `${schemaName} is generated as a TypeScript enum`);
    }
  }

  const index = readFileSync(join(sourceRoot, 'index.ts'), 'utf8');
  assert(index.includes("export * from './api/api';"));
  assert(index.includes("export * from './model/models';"));

  return {
    services: [...services].sort(),
    operations: operations.length,
    models: generatedModelPaths.length,
    modelDomains: actualDomainCounts,
    typescriptFiles: typescriptFiles.length,
  };
}

const deterministicMetadata = /(^|\/)\.openapi-generator\//;

export function buildManifest(root, filter = () => true) {
  const entries = walk(root)
    .map(({ path, symbolicLink }) => {
      const rel = relative(root, path).replaceAll('\\', '/');
      return { rel, symbolicLink };
    })
    .filter(({ rel }) => filter(rel));
  return new Map(entries.map(({ rel, symbolicLink }) => [rel, { symbolicLink }]));
}

export function diffManifests(expectedRoot, actualRoot, expected, actual) {
  const added = [];
  const removed = [];
  const changed = [];
  for (const path of actual.keys()) {
    if (!expected.has(path)) {
      added.push(path);
    }
  }
  for (const [path, expectedEntry] of expected) {
    if (!actual.has(path)) {
      removed.push(path);
      continue;
    }
    const actualEntry = actual.get(path);
    if (expectedEntry.symbolicLink !== actualEntry.symbolicLink) {
      changed.push(path);
      continue;
    }
    const expectedContent = readFileSync(join(expectedRoot, path));
    const actualContent = readFileSync(join(actualRoot, path));
    if (!expectedContent.equals(actualContent)) {
      changed.push(path);
    }
  }
  return { added, removed, changed };
}

function verifyTemporaryRegeneration(name) {
  const { sourceRoot } = clientTarget(name);
  const tempRoot = mkdtempSync(join(tmpdir(), `talabat-api-verify-${name}-`));
  try {
    generateClient(name, tempRoot);
    const committed = buildManifest(sourceRoot, (rel) => !deterministicMetadata.test(rel));
    const generated = buildManifest(tempRoot, (rel) => !deterministicMetadata.test(rel));
    const { added, removed, changed } = diffManifests(sourceRoot, tempRoot, committed, generated);
    const drift = [...added, ...removed, ...changed];
    if (drift.length > 0) {
      for (const path of added) {
        console.error(`ADDED    ${path}`);
      }
      for (const path of removed) {
        console.error(`REMOVED  ${path}`);
      }
      for (const path of changed) {
        console.error(`CHANGED  ${path}`);
      }
      throw new Error(
        `Generated-client drift: ${added.length} added, ${removed.length} removed, ${changed.length} changed relative to committed projects/api-${name}/src`,
      );
    }
    console.log(
      `[${name}] Temporary regeneration matches committed generated source (${committed.size} files).`,
    );
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

export function verifyClient(name) {
  const summary = runStructuralChecks(name);
  console.log(
    `[${name}] Structural checks passed: ${summary.operations} operations, ${summary.services.length} API services, ${summary.models} models across ${Object.keys(summary.modelDomains).length} domains, and ${summary.typescriptFiles} TypeScript files.`,
  );
  verifyTemporaryRegeneration(name);
}

const isDirectExecution =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  // No argument verifies every generated client; a client name verifies only that one.
  const requested = process.argv[2];
  try {
    for (const name of requested ? [clientTarget(requested).name] : clientNames) {
      verifyClient(name);
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
