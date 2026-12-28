import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

import {
  baseGeneratorJarPath,
  cleanGeneratedSource,
  clientTarget,
  ensureBaseGeneratorJar,
  pinnedGeneratorVersion,
} from './api-generator.mjs';

async function withTempDir(callback) {
  const root = await mkdtemp(join(tmpdir(), 'talabat-api-generator-'));
  try {
    await callback(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('pinnedGeneratorVersion reads generator-cli.version from openapitools.json', async () => {
  await withTempDir(async (root) => {
    const config = join(root, 'openapitools.json');
    await writeFile(config, JSON.stringify({ 'generator-cli': { version: '7.11.0' } }));

    assert.equal(pinnedGeneratorVersion(config), '7.11.0');
  });
});

test('pinnedGeneratorVersion fails clearly when no version is pinned', async () => {
  await withTempDir(async (root) => {
    const config = join(root, 'openapitools.json');
    await writeFile(config, JSON.stringify({ 'generator-cli': {} }));

    assert.throws(() => pinnedGeneratorVersion(config), /generator-cli\.version/);
  });
});

test('baseGeneratorJarPath points at the CLI versions cache', () => {
  assert.equal(
    baseGeneratorJarPath('7.11.0', join('cli-root')),
    join('cli-root', 'versions', '7.11.0.jar'),
  );
});

test('ensureBaseGeneratorJar does not download when the jar is already cached', () => {
  let downloads = 0;

  ensureBaseGeneratorJar({
    jarPath: 'cached.jar',
    exists: () => true,
    download: () => {
      downloads += 1;
    },
  });

  assert.equal(downloads, 0);
});

test('ensureBaseGeneratorJar downloads the pinned jar when it is missing', () => {
  let present = false;
  let downloads = 0;

  ensureBaseGeneratorJar({
    jarPath: 'missing.jar',
    exists: () => present,
    download: () => {
      downloads += 1;
      present = true;
    },
  });

  assert.equal(downloads, 1);
});

test('ensureBaseGeneratorJar fails clearly when the download does not produce the jar', () => {
  assert.throws(
    () =>
      ensureBaseGeneratorJar({
        jarPath: 'still-missing.jar',
        exists: () => false,
        download: () => {},
      }),
    /still-missing\.jar/,
  );
});

test('clientTarget resolves the Delivery client to its own source folder and config', () => {
  const root = resolve('workspace-root');
  const target = clientTarget('delivery', root);

  assert.equal(target.name, 'delivery');
  assert.equal(target.sourceRoot, join(root, 'projects', 'api-delivery', 'src'));
  assert.equal(target.config, join(root, 'openapi', 'delivery.config.json'));
});

test('clientTarget keeps the Customer client in its existing source folder and config', () => {
  const root = resolve('workspace-root');
  const target = clientTarget('customer', root);

  assert.equal(target.sourceRoot, join(root, 'projects', 'api-customer', 'src'));
  assert.equal(target.config, join(root, 'openapi', 'customer.config.json'));
});

test('clientTarget resolves the Owner client to its own source folder and config', () => {
  const root = resolve('workspace-root');
  const target = clientTarget('owner', root);

  assert.equal(target.sourceRoot, join(root, 'projects', 'api-owner', 'src'));
  assert.equal(target.config, join(root, 'openapi', 'owner.config.json'));
});

test('clientTarget rejects an unknown client', () => {
  assert.throws(() => clientTarget('admin'), /Unknown client target 'admin'/);
});

async function withFakeWorkspace(callback) {
  await withTempDir(async (root) => {
    for (const client of ['customer', 'delivery', 'owner']) {
      const source = join(root, 'projects', `api-${client}`, 'src');
      await mkdir(source, { recursive: true });
      await writeFile(join(source, 'index.ts'), `// ${client}\n`);
    }
    await callback(root);
  });
}

test('cleaning the Delivery client removes only its source folder', async () => {
  await withFakeWorkspace(async (root) => {
    cleanGeneratedSource(clientTarget('delivery', root));

    assert.equal(existsSync(join(root, 'projects', 'api-delivery', 'src')), false);
    assert.equal(existsSync(join(root, 'projects', 'api-delivery')), true);
    assert.equal(existsSync(join(root, 'projects', 'api-customer', 'src', 'index.ts')), true);
  });
});

test('cleaning the Owner client removes only its source folder', async () => {
  await withFakeWorkspace(async (root) => {
    cleanGeneratedSource(clientTarget('owner', root));

    assert.equal(existsSync(join(root, 'projects', 'api-owner', 'src')), false);
    assert.equal(existsSync(join(root, 'projects', 'api-customer', 'src', 'index.ts')), true);
    assert.equal(existsSync(join(root, 'projects', 'api-delivery', 'src', 'index.ts')), true);
  });
});

test('cleaning a target refuses any folder other than that client source folder', async () => {
  await withFakeWorkspace(async (root) => {
    const delivery = clientTarget('delivery', root);
    const customerSource = join(root, 'projects', 'api-customer', 'src');

    for (const directory of [
      customerSource,
      root,
      join(root, 'projects'),
      join(root, 'projects', 'api-delivery'),
      join(root, 'projects', 'api-delivery', 'src', '..', '..', 'api-customer', 'src'),
      tmpdir(),
    ]) {
      assert.throws(
        () => cleanGeneratedSource(delivery, directory),
        /Refusing to clean unexpected path/,
        `cleaned ${directory}`,
      );
    }
    assert.equal(existsSync(join(customerSource, 'index.ts')), true);
    assert.equal(existsSync(join(delivery.sourceRoot, 'index.ts')), true);
  });
});
