import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

/** Issue 67: the shared parts know segments, colours and words, so no app and no `api-*` client may be imported. */
describe('shared-ui neutrality', () => {
  it('imports only Angular and its own files', () => {
    const root = join(process.cwd(), 'projects/shared-ui/src');
    const sources = readdirSync(root, { recursive: true, encoding: 'utf8' }).filter(
      (path) => path.endsWith('.ts') && !path.endsWith('.spec.ts'),
    );
    const foreign = sources.flatMap((path) =>
      [...readFileSync(join(root, path), 'utf8').matchAll(/from\s+'([^']+)'/g)]
        .map((match) => match[1] ?? '')
        .filter((specifier) => !/^(@angular\/|\.\.?\/)/.test(specifier) || /(customer|delivery|api-)/.test(specifier))
        .map((specifier) => `${path}: ${specifier}`),
    );

    expect(sources.length).toBeGreaterThan(8);
    expect(foreign).toEqual([]);
  });
});
