import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { NavigationComponent } from './app/layout/navigation.component';

/**
 * The Owner skin (DESIGN.md section 8.2; specs/009 D11): 56px touch targets, 15px body text, tabs at the bottom that turn
 * into a side rail from 768px, and safe-area padding, on top of the shared-ui primitives stylesheet.
 */
const workspaceRoot = process.cwd();
const ownerStylesheet = join(workspaceRoot, 'projects/owner/src/styles.css');
const sharedStylesheet = join(workspaceRoot, 'projects/shared-ui/src/styles/primitives.css');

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

/** The declarations of the first rule whose selector list contains `selector` exactly. */
function ruleBody(css: string, selector: string): string {
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = (match[1] ?? '').split(',').map((part) => part.trim());
    if (selectors.includes(selector)) {
      return match[2] ?? '';
    }
  }
  return '';
}

function declaration(body: string, property: string): string | undefined {
  return new RegExp(`(?:^|[;\\s])${property}\\s*:\\s*([^;]+);`).exec(body)?.[1]?.trim();
}

describe('Owner skin', () => {
  const css = withoutComments(readFileSync(ownerStylesheet, 'utf8'));

  it('sets 56px touch targets and a 64px primary lifecycle action', () => {
    const root = ruleBody(css, ':root');

    expect(declaration(root, '--tal-touch-target')).toBe('3.5rem');
    expect(declaration(root, '--tal-touch-target-lg')).toBe('4rem');
  });

  it('sets 15px body text (DESIGN.md section 3)', () => {
    expect(declaration(ruleBody(css, 'body'), 'font-size')).toBe('0.9375rem');
  });

  it('leaves the text of buttons and fields to the shared sheet, which a rule outside a layer would override', () => {
    const unlayered = /^(?:button|input|select|textarea)\b[^{]*\{[^}]*\bfont(?:-size|-weight)?\s*:/m;

    expect(unlayered.test(css)).toBe(false);
  });

  it('sizes every navigation item to the touch target', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(NavigationComponent);
    await fixture.whenStable();

    const links = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>);
    expect(links).toHaveLength(4);
    expect(links.every((link) => link.classList.contains('tal-owner-nav__link'))).toBe(true);
    expect(declaration(ruleBody(css, '.tal-owner-nav__link'), 'min-block-size')).toBe('var(--tal-touch-target)');
  });

  it('changes the layout at 768px and nowhere else, so a tablet at 200% zoom gets the tabs', () => {
    expect([...css.matchAll(/@media \((?:min|max)-width:[^)]*\)/g)].map(([query]) => query)).toEqual([
      '@media (min-width: 48rem)',
      '@media (min-width: 48rem)',
    ]);
  });

  it('pads the header and the tabs for the device safe areas', () => {
    expect(declaration(ruleBody(css, '.tal-owner-shell'), 'padding-block-start')).toContain('env(safe-area-inset-top)');
    expect(declaration(ruleBody(css, '.tal-owner-nav'), 'padding-block-end')).toContain('env(safe-area-inset-bottom)');
  });

  it('puts every state before a kitchen on a white sheet over the night tiles, 30rem wide at most (board 45)', () => {
    expect(declaration(ruleBody(css, '.tal-owner-access'), 'background')).toBe('var(--color-night)');
    expect(declaration(ruleBody(css, '.tal-owner-access__sheet'), 'background')).toBe('var(--color-canvas)');
    expect(declaration(ruleBody(css, '.tal-owner-access__sheet'), 'padding')).toContain('env(safe-area-inset-bottom)');
    expect(css).toMatch(/\.tal-owner-access__sheet\s*\{[^}]*max-inline-size: 30rem;/);
  });

  it('imports the shared-ui primitives stylesheet and does not redefine a primitive', () => {
    const imports = [...css.matchAll(/@import\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
    const resolved = imports
      .filter((path) => path.startsWith('.'))
      .map((path) => resolve(dirname(ownerStylesheet), path));

    expect(resolved).toContain(resolve(sharedStylesheet));
    expect(
      primitiveRoots.filter((root) => new RegExp(`\\.${root}(?![\\w])(?:[-_]{1,2}[\\w-]+)?[^{]*\\{`).test(css)),
    ).toEqual([]);
  });

  it('sets every semantic variable the shared primitives stylesheet reads', () => {
    const sharedCss = withoutComments(readFileSync(sharedStylesheet, 'utf8'));
    const read = new Set([...sharedCss.matchAll(/var\(\s*(--tal-[\w-]+)/g)].map((match) => match[1] ?? ''));
    const defined = new Set([...css.matchAll(/(--tal-[\w-]+)\s*:/g)].map((match) => match[1] ?? ''));

    expect(read.size).toBeGreaterThan(10);
    expect([...read].filter((name) => !defined.has(name))).toEqual([]);
  });
});
