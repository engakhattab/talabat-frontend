import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/**
 * Production bundle audit for one app (constitution: every feature route is lazy-loaded). It reads the esbuild
 * stats.json of `ng build <app> --configuration production --stats-json` and fails when any
 * `projects/<app>/src/app/features/**` source sits in the main bundle, i.e. a feature was imported eagerly.
 * The size budgets themselves are enforced by the build (angular.json); this audit reports the initial size.
 */
const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function normalize(path) {
  return path.replaceAll('\\', '/');
}

function summarizeBytes(bytes) {
  return `${(bytes / 1024).toFixed(2)} kB`;
}

export function findStatsJson(app, root = workspaceRoot) {
  const distRoot = resolve(root, 'dist', app);
  const candidates = [join(distRoot, 'browser', 'stats.json'), join(distRoot, 'stats.json')];
  const found = candidates.find((candidate) => existsSync(candidate));
  if (!found) {
    throw new Error(`stats.json not found under ${distRoot}. Run a production build with --stats-json first.`);
  }
  return found;
}

export function auditBundle({ app, statsPath }) {
  const stats = JSON.parse(readFileSync(statsPath, 'utf8'));
  const outputEntries = Object.entries(stats.outputs ?? {}).filter(([, output]) => typeof output.bytes === 'number');
  const mainEntry = outputEntries.find(([, output]) =>
    normalize(output.entryPoint ?? '').endsWith(`projects/${app}/src/main.ts`),
  );
  if (!mainEntry) {
    throw new Error(`No main bundle output for "${app}" found in ${statsPath}`);
  }
  const stylesEntry = outputEntries.find(([, output]) => (output.entryPoint ?? '').startsWith('angular:styles'));

  const [, mainOutput] = mainEntry;
  const mainBytes = mainOutput.bytes;
  const stylesBytes = stylesEntry ? stylesEntry[1].bytes : 0;
  const mainInputs = mainOutput.inputs ?? {};
  const inputBytes = stats.inputs ?? {};
  const largestInputs = Object.keys(mainInputs)
    .map((path) => ({ path, bytes: inputBytes[path]?.bytes ?? mainInputs[path]?.bytes ?? 0 }))
    .sort((a, b) => b.bytes - a.bytes);
  const featurePrefix = `projects/${app}/src/app/features/`;
  const featureInputsInMain = largestInputs.map(({ path }) => normalize(path)).filter((path) => path.startsWith(featurePrefix));

  return {
    ok: featureInputsInMain.length === 0,
    mainBytes,
    stylesBytes,
    initialBytes: mainBytes + stylesBytes,
    largestInputs,
    featureInputsInMain,
  };
}

/** Command line: `node tools/verify-app-bundle.mjs <app>`; exits 1 when the audit fails. */
export function runBundleAudit(app) {
  const statsPath = findStatsJson(app);
  const result = auditBundle({ app, statsPath });

  console.log(`Stats: ${statsPath}`);
  console.log(
    `Initial total: ${summarizeBytes(result.initialBytes)} (main ${summarizeBytes(result.mainBytes)} + styles ${summarizeBytes(result.stylesBytes)})`,
  );
  console.log('Largest main inputs:');
  for (const { path, bytes } of result.largestInputs.slice(0, 10)) {
    console.log(`  ${summarizeBytes(bytes)}  ${path}`);
  }

  if (!result.ok) {
    console.error(
      `Bundle audit FAILED: ${app} feature source found in the main bundle:\n${result.featureInputsInMain.join('\n')}`,
    );
    process.exit(1);
  }
  console.log(`Bundle audit PASS: no projects/${app}/src/app/features/** source is included in the main bundle.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const app = process.argv[2];
  if (!app) {
    console.error('Usage: node tools/verify-app-bundle.mjs <app>');
    process.exit(2);
  }
  runBundleAudit(app);
}
