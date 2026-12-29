// Catalogue #71 (design D21): the frontend workflow builds and tests both apps on every push, and the live E2E job
// runs only on manual dispatch. Plain text checks per job block: no YAML dependency for one workflow file.
import { strict as assert } from 'node:assert';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const workflows = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '.github', 'workflows');
const workflowPath = resolve(workflows, 'frontend-ci.yml');

/** The text of one top-level job (two-space indented key under `jobs:`), up to the next job. */
function jobBlock(text, name) {
  const lines = text.split(/\r?\n/u);
  const start = lines.findIndex((line) => line === `  ${name}:`);
  assert.notEqual(start, -1, `job '${name}' is missing`);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^ {2}[A-Za-z0-9_-]+:\s*$/u.test(line));
  return rest.slice(0, end === -1 ? undefined : end).join('\n');
}

/** Every `run:` command of a job, trimmed. */
function runs(block) {
  return [...block.matchAll(/^\s+run:\s*(.+)$/gmu)].map((match) => match[1].trim());
}

test('the Customer workflow is renamed frontend-ci.yml', () => {
  assert.ok(existsSync(workflowPath), 'frontend-ci.yml does not exist');
  assert.ok(!existsSync(resolve(workflows, 'customer-ci.yml')), 'customer-ci.yml still exists beside it');
});

test('validation runs every app\'s unit tests, the client checks and every production build', () => {
  const commands = runs(jobBlock(readFileSync(workflowPath, 'utf8'), 'frontend-validation'));
  for (const expected of [
    'npm ci',
    'npm run test:openapi-tools',
    'npm run api:verify',
    'npm run test:build-tools',
    'npm run test:e2e-delivery-support',
    'npm run test:e2e-owner-support',
    'npx ng test core-config --watch=false',
    'npx ng test core-auth --watch=false',
    'npx ng test core-http --watch=false',
    'npx ng test shared-ui --watch=false',
    'npx ng test shared-util --watch=false',
    'npx ng test customer --watch=false',
    'npx ng test delivery --watch=false',
    'npx ng test owner --watch=false',
    'npm run build:customer:production',
    'npm run build:delivery:production',
    'npm run build:owner:production',
  ]) {
    assert.ok(commands.includes(expected), `validation does not run '${expected}'`);
  }
});

test('api:gen and api:verify cover all three generated clients', () => {
  const verifier = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), 'verify-generated-api.mjs'), 'utf8');
  const packageJson = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'package.json');
  const { scripts } = JSON.parse(readFileSync(packageJson, 'utf8'));
  for (const client of ['customer', 'delivery', 'owner']) {
    assert.match(verifier, new RegExp(client, 'u'));
    assert.ok(scripts['api:gen'].includes(`npm run api:gen:${client}`), `api:gen skips ${client}`);
    assert.ok(scripts[`api:gen:${client}`], `api:gen:${client} is missing`);
  }
});

test('the workflow triggers on push and pull requests, and live E2E only on manual dispatch', () => {
  const text = readFileSync(workflowPath, 'utf8');
  assert.match(text, /^\s{2}push:/mu);
  assert.match(text, /^\s{2}pull_request:/mu);
  assert.match(text, /^\s{2}workflow_dispatch:/mu);
  assert.doesNotMatch(text, /^\s{2}schedule:/mu, 'live E2E must stay manual: no schedule trigger');
  const live = jobBlock(text, 'live-e2e');
  assert.match(live, /^\s{4}if: github\.event_name == 'workflow_dispatch'\s*$/mu);
});

test('the live job runs the Delivery suite with the agent password from secrets only', () => {
  const live = jobBlock(readFileSync(workflowPath, 'utf8'), 'live-e2e');
  const commands = runs(live);
  assert.ok(commands.includes('npm run e2e:delivery:preflight'), 'live job does not run the Delivery preflight');
  assert.ok(commands.includes('npm run e2e:delivery'), 'live job does not run the Delivery suite');
  assert.match(live, /E2E_AGENT_PASSWORD: \$\{\{ secrets\.E2E_AGENT_PASSWORD \}\}/u);
  assert.match(live, /https:\/\/localhost:7225\/health/u, 'live job does not probe the Delivery API');
  assert.match(live, /http:\/\/localhost:4300\/assets\/config\.json/u, 'live job does not probe the Delivery app');
});

test('the live job uploads nothing that holds a typed password or a token', () => {
  assert.doesNotMatch(jobBlock(readFileSync(workflowPath, 'utf8'), 'live-e2e'), /playwright-report/u);
  for (const config of ['playwright.config.ts', 'playwright.delivery.config.ts', 'playwright.owner.config.ts']) {
    const text = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '..', config), 'utf8');
    assert.match(text, /trace: process\.env\['CI'\] \? 'off'/u, `${config} records a trace in CI`);
  }
});

test('the live job runs the Owner suite with the owner password from secrets only', () => {
  const live = jobBlock(readFileSync(workflowPath, 'utf8'), 'live-e2e');
  const commands = runs(live);
  assert.ok(commands.includes('npm run e2e:owner:preflight'), 'live job does not run the Owner preflight');
  assert.ok(commands.includes('npm run e2e:owner'), 'live job does not run the Owner suite');
  assert.match(live, /E2E_OWNER_PASSWORD: \$\{\{ secrets\.E2E_OWNER_PASSWORD \}\}/u);
  assert.match(live, /https:\/\/localhost:7410\/api\/owner\/restaurants/u, 'live job does not probe the Owner API');
  assert.match(live, /http:\/\/localhost:4500\/assets\/config\.json/u, 'live job does not probe the Owner app');
});
