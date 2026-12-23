import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Test catalogue 20 (specs/008, DESIGN.md §10): people see "Otlob". "Talabat" stays in code, so comments, package
 * imports and client ids are left out of the scan. The header and the order's "Cancelled by" have their own tests.
 */
const root = join(process.cwd(), 'projects/customer/src');

function withoutComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\/|<!--[\s\S]*?-->|^\s*\/\/.*$/gm, '');
}

describe('the product name in the Customer app', () => {
  it('is the page title', () => {
    expect(/<title>([^<]*)<\/title>/.exec(readFileSync(join(root, 'index.html'), 'utf8'))?.[1]).toBe('Otlob');
  });

  it('is never "Talabat" in a template or a message', () => {
    const files = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((path) => /\.(ts|html)$/.test(path) && !path.endsWith('.spec.ts'))
      .map((path) => join(root, path));

    expect(files.length).toBeGreaterThan(20);
    expect(files.filter((file) => /\bTalabat\b/.test(withoutComments(readFileSync(file, 'utf8')))).map((file) => relative(root, file))).toEqual([]);
  });
});
