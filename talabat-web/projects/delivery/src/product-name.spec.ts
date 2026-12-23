import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { Route } from '@angular/router';

import { routes } from './app/app.routes';

/**
 * Test catalogue 20 (specs/008, DESIGN.md §10): people see "Otlob". "Talabat" stays in code, so comments, package
 * imports and client ids are left out of the scan.
 */
const root = join(process.cwd(), 'projects/delivery/src');

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, '');
}

function titles(list: readonly Route[]): string[] {
  return list.flatMap((route) => [
    ...(typeof route.title === 'string' ? [route.title] : []),
    ...titles(route.children ?? []),
  ]);
}

describe('the product name in the Delivery app', () => {
  it('ends every page title', () => {
    const all = titles(routes);

    expect(all).toHaveLength(8);
    expect(all.filter((title) => !title.endsWith(' · Otlob Agent'))).toEqual([]);
    expect(/<title>([^<]*)<\/title>/.exec(readFileSync(join(root, 'index.html'), 'utf8'))?.[1]).toBe('Otlob Agent');
  });

  it('is never "Talabat" in a template, a header or a message', () => {
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.(ts|html)$/.test(path) && !path.endsWith('.spec.ts'))
      .map((path) => join(root, path));

    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => /\bTalabat\b/.test(withoutComments(readFileSync(file, 'utf8')))).map((file) => relative(root, file))).toEqual([]);
  });
});
