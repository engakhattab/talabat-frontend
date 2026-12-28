import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { BottomNavComponent } from './app/layout/bottom-nav.component';

/**
 * The Delivery operations skin (DESIGN.md section 8.1, design D6, ADR-0002; test catalogue T3 #22): 56px minimum
 * touch targets, a 64px primary lifecycle action, 16px body text, a handset-width column and safe-area padding,
 * on top of the shared-ui primitives stylesheet.
 */
const workspaceRoot = process.cwd();
const deliveryStylesheet = join(workspaceRoot, 'projects/delivery/src/styles.css');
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

describe('Delivery operations skin', () => {
  const css = withoutComments(readFileSync(deliveryStylesheet, 'utf8'));

  it('sets 56px touch targets and a 64px primary lifecycle action', () => {
    const root = ruleBody(css, ':root');

    expect(declaration(root, '--tal-touch-target')).toBe('3.5rem');
    expect(declaration(root, '--tal-touch-target-lg')).toBe('4rem');
  });

  it('sets 16px body text', () => {
    expect(declaration(ruleBody(css, 'body'), 'font-size')).toBe('1rem');
  });

  it('leaves the text of buttons and fields to the shared sheet, which a rule outside a layer would override', () => {
    const unlayered = /^(?:button|input|select|textarea)\b[^{]*\{[^}]*\bfont(?:-size|-weight)?\s*:/m;

    expect(unlayered.test(css)).toBe(false);
  });

  it('sizes every bottom-navigation item to the touch target', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(BottomNavComponent);
    await fixture.whenStable();

    const links = Array.from(fixture.nativeElement.querySelectorAll('a') as NodeListOf<HTMLAnchorElement>);
    expect(links).toHaveLength(3);
    expect(links.every((link) => link.classList.contains('tal-ops-nav-link'))).toBe(true);
    expect(declaration(ruleBody(css, '.tal-ops-nav-link'), 'min-block-size')).toBe('var(--tal-touch-target)');
  });

  it('lays the app out as a handset-width column centred on wide screens', () => {
    const shell = ruleBody(css, '.tal-ops-shell');

    expect(declaration(shell, 'max-inline-size')).toBe('30rem');
    expect(declaration(shell, 'margin-inline')).toBe('auto');
  });

  it('pads the brand bar and the bottom navigation for the device safe areas', () => {
    expect(declaration(ruleBody(css, '.tal-ops-header'), 'padding-block-start')).toContain('env(safe-area-inset-top)');
    expect(declaration(ruleBody(css, '.tal-ops-bottom-nav'), 'padding-block-end')).toContain(
      'env(safe-area-inset-bottom)',
    );
  });

  it('imports the shared-ui primitives stylesheet and does not redefine a primitive', () => {
    const imports = [...css.matchAll(/@import\s+['"]([^'"]+)['"]/g)].map((match) => match[1] ?? '');
    const resolved = imports
      .filter((path) => path.startsWith('.'))
      .map((path) => resolve(dirname(deliveryStylesheet), path));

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
