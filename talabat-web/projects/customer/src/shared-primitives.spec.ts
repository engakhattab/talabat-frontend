import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

/**
 * The Customer renders the shared-ui primitives from the stylesheet shared-ui owns (design D5, test catalogue T1 #12):
 * it imports that sheet, does not redefine the primitives, and sets every semantic variable the sheet reads.
 */
const workspaceRoot = process.cwd();
const customerStylesheet = join(workspaceRoot, 'projects/customer/src/styles.css');
const sharedStylesheet = join(workspaceRoot, 'projects/shared-ui/src/styles/primitives.css');

/** The primitive root classes; each is the start of every rule the shared sheet owns for that primitive. */
const primitiveRoots = [
  'tal-button',
  'tal-card',
  'tal-input',
  'tal-input-field',
  'tal-status-chip',
  'tal-spinner',
  'tal-state',
  'tal-dialog-backdrop',
  'tal-dialog-panel',
  'tal-sheet-panel',
  'tal-visually-hidden',
  'tal-order-ring',
  'tal-stage-line',
  'tal-plate',
  'tal-slide',
  'tal-ticket',
  'tal-strip',
  'tal-switch',
  'tal-fixed-number',
  'tal-logo',
  'tal-floor-tiles',
];

function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, '');
}

describe('Customer use of the shared-ui primitives stylesheet', () => {
  const customerCss = withoutComments(readFileSync(customerStylesheet, 'utf8'));

  it('imports the shared-ui primitives stylesheet', () => {
    const imports = [...customerCss.matchAll(/@import\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
    const resolved = imports.filter((path) => path.startsWith('.')).map((path) => resolve(dirname(customerStylesheet), path));

    expect(resolved).toContain(resolve(sharedStylesheet));
  });

  it('does not redefine a shared primitive', () => {
    const redefined = primitiveRoots.filter((root) => new RegExp(`\\.${root}(?![\\w])(?:[-_]{1,2}[\\w-]+)?[^{]*\\{`).test(customerCss));

    expect(redefined).toEqual([]);
  });

  it('leaves the text of buttons and fields to the shared sheet, which a rule outside a layer would override', () => {
    const unlayered = /^(?:button|input|select|textarea)\b[^{]*\{[^}]*\bfont(?:-size|-weight)?\s*:/m;

    expect(unlayered.test(customerCss)).toBe(false);
  });

  it('sets every semantic variable the shared stylesheet reads', () => {
    const sharedCss = withoutComments(readFileSync(sharedStylesheet, 'utf8'));
    const read = new Set([...sharedCss.matchAll(/var\(\s*(--tal-[\w-]+)/g)].map((match) => match[1] ?? ''));
    const defined = new Set([...customerCss.matchAll(/(--tal-[\w-]+)\s*:/g)].map((match) => match[1] ?? ''));

    expect(read.size).toBeGreaterThan(10);
    expect([...read].filter((name) => !defined.has(name))).toEqual([]);
  });
});
