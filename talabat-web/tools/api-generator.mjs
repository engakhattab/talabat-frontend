import { existsSync, lstatSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const workspaceRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const generatorRoot = resolve(workspaceRoot, 'tools', 'talabat-openapi-generator');
export const generatorJar = resolve(generatorRoot, 'target', 'talabat-openapi-generator-1.0.0.jar');
export const generatorTemplates = resolve(workspaceRoot, 'openapi', 'templates', 'typescript-angular');
export const cliRoot = resolve(workspaceRoot, 'node_modules', '@openapitools', 'openapi-generator-cli');
export const cliEntry = resolve(cliRoot, 'main.js');
export const openApiToolsConfig = resolve(workspaceRoot, 'openapitools.json');

// The generated clients. Each one owns exactly projects/api-<name>/src and openapi/<name>.config.json.
export const clientNames = Object.freeze(['customer', 'delivery', 'owner']);

export function clientTarget(name, root = workspaceRoot) {
  if (!clientNames.includes(name)) {
    throw new Error(`Unknown client target '${name}'. Expected one of: ${clientNames.join(', ')}`);
  }
  const projectRoot = resolve(root, 'projects', `api-${name}`);
  return Object.freeze({
    name,
    projectRoot,
    sourceRoot: join(projectRoot, 'src'),
    config: resolve(root, 'openapi', `${name}.config.json`),
  });
}

export function pinnedGeneratorVersion(configPath = openApiToolsConfig) {
  const version = JSON.parse(readFileSync(configPath, 'utf8'))['generator-cli']?.version;
  if (typeof version !== 'string' || version.length === 0) {
    throw new Error(`${configPath} must pin generator-cli.version`);
  }
  return version;
}

export function baseGeneratorJarPath(version, root = cliRoot) {
  return join(root, 'versions', `${version}.jar`);
}

// The CLI only auto-downloads its pinned base jar when no --custom-generator is passed, and the
// jar lives inside node_modules, so a fresh `npm ci` (local or CI) leaves it missing and generation
// fails with "no main manifest attribute". Download it explicitly before generating.
export function ensureBaseGeneratorJar({ jarPath, exists = existsSync, download }) {
  if (exists(jarPath)) {
    return;
  }
  download();
  if (!exists(jarPath)) {
    throw new Error(`OpenAPI Generator base jar is still missing after download: ${jarPath}`);
  }
}

function run(command, args, cwd = workspaceRoot) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', shell: false });
  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    throw new Error(`${command} exited with code ${result.status}`);
  }
}

export function buildGenerator() {
  const wrapper = resolve(generatorRoot, process.platform === 'win32' ? 'mvnw.cmd' : 'mvnw');
  if (!existsSync(wrapper)) {
    throw new Error(`Maven Wrapper is missing: ${wrapper}`);
  }
  const arguments_ = ['--no-transfer-progress', 'clean', 'verify'];
  if (process.platform === 'win32') {
    run(
      process.env.ComSpec ?? 'cmd.exe',
      ['/d', '/s', '/c', wrapper, ...arguments_],
      generatorRoot,
    );
  } else {
    run('sh', [wrapper, ...arguments_], generatorRoot);
  }
}

function assertSafeGeneratedSource(target, directory) {
  const resolved = resolve(directory);
  if (resolved !== target.sourceRoot || dirname(resolved) !== target.projectRoot) {
    throw new Error(
      `Refusing to clean unexpected path for the ${target.name} client: ${resolved} (only ${target.sourceRoot})`,
    );
  }
  if (existsSync(resolved) && lstatSync(resolved).isSymbolicLink()) {
    throw new Error(`Refusing to clean symbolic link: ${resolved}`);
  }
}

export function cleanGeneratedSource(target, directory = target.sourceRoot) {
  assertSafeGeneratedSource(target, directory);
  rmSync(resolve(directory), { recursive: true, force: true });
}

function generateTo(target, outputDirectory) {
  if (!existsSync(generatorJar)) {
    buildGenerator();
  }
  if (!existsSync(cliEntry)) {
    throw new Error('OpenAPI Generator CLI is not installed. Run npm install first.');
  }
  ensureBaseGeneratorJar({
    jarPath: baseGeneratorJarPath(pinnedGeneratorVersion()),
    download: () => run(process.execPath, [cliEntry, 'version']),
  });
  run(process.execPath, [
    cliEntry,
    `--custom-generator=${generatorJar}`,
    'generate',
    '-c',
    target.config,
    '-o',
    outputDirectory,
    '-t',
    generatorTemplates,
  ]);
}

// Generates one client. With no output directory it replaces the committed source of that client
// only; verification passes a temporary directory instead, which is never cleaned here.
export function generateClient(name, outputDirectory) {
  const target = clientTarget(name);
  const output = outputDirectory ?? target.sourceRoot;
  if (output === target.sourceRoot) {
    cleanGeneratedSource(target);
  }
  generateTo(target, output);
}

const isDirectExecution =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectExecution) {
  const [command, name] = process.argv.slice(2);
  switch (command) {
    case 'build':
      buildGenerator();
      break;
    case 'clean':
      cleanGeneratedSource(clientTarget(name));
      break;
    case 'generate':
      generateClient(name);
      break;
    default:
      throw new Error(
        `Usage: node tools/api-generator.mjs <build | clean <client> | generate <client>> (client: ${clientNames.join(' | ')})`,
      );
  }
}
