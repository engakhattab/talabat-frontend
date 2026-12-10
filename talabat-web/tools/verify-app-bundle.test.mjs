import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, it } from 'node:test';

import { auditBundle } from './verify-app-bundle.mjs';

/**
 * The production bundle audit (constitution: every feature route lazy-loaded) for each app. It reads the esbuild
 * stats.json of a production build and fails when any `projects/<app>/src/app/features/**` source is in the main
 * bundle, which means a feature was imported eagerly.
 */
const directories = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function writeStats(app, mainInputs) {
  const directory = mkdtempSync(join(tmpdir(), 'bundle-audit-'));
  directories.push(directory);
  const inputs = Object.fromEntries(mainInputs.map((path) => [path, { bytesInOutput: 100 }]));
  const stats = {
    inputs: Object.fromEntries(mainInputs.map((path) => [path, { bytes: 100 }])),
    outputs: {
      'main-ABC.js': { bytes: 2000, entryPoint: `projects/${app}/src/main.ts`, inputs },
      'styles-DEF.css': { bytes: 500, entryPoint: 'angular:styles/global:styles', inputs: {} },
      'chunk-GHI.js': { bytes: 300, inputs: {} },
    },
  };
  const statsPath = join(directory, 'stats.json');
  writeFileSync(statsPath, JSON.stringify(stats));
  return statsPath;
}

describe('auditBundle', () => {
  it('passes a Delivery main bundle that holds only the shell and core', () => {
    const statsPath = writeStats('delivery', [
      'projects/delivery/src/main.ts',
      'projects/delivery/src/app/layout/delivery-shell.component.ts',
      'projects/delivery/src/app/core/config/provide-delivery-config.ts',
    ]);

    const result = auditBundle({ app: 'delivery', statsPath });

    assert.equal(result.ok, true);
    assert.deepEqual(result.featureInputsInMain, []);
    assert.equal(result.initialBytes, 2500);
  });

  it('fails a Delivery main bundle that holds a feature page, also with Windows path separators', () => {
    const statsPath = writeStats('delivery', [
      'projects/delivery/src/main.ts',
      'projects\\delivery\\src\\app\\features\\queue\\queue.page.ts',
    ]);

    const result = auditBundle({ app: 'delivery', statsPath });

    assert.equal(result.ok, false);
    assert.deepEqual(result.featureInputsInMain, ['projects/delivery/src/app/features/queue/queue.page.ts']);
  });

  it('keeps the Customer audit: a Customer feature in the Customer main bundle fails', () => {
    const statsPath = writeStats('customer', [
      'projects/customer/src/main.ts',
      'projects/customer/src/app/features/cart/cart.store.ts',
    ]);

    assert.equal(auditBundle({ app: 'customer', statsPath }).ok, false);
  });

  it('refuses stats without a main bundle for the app', () => {
    const statsPath = writeStats('customer', ['projects/customer/src/main.ts']);

    assert.throws(() => auditBundle({ app: 'delivery', statsPath }), /No main bundle/);
  });
});
