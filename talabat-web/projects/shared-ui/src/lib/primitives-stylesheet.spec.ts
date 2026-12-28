import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * shared-ui owns the stylesheet for its primitives (design D5, ADR-0002), so every app renders them the same way and
 * a second app does not copy the CSS. The sheet reads only semantic `--tal-*` variables; each app sets their values.
 */
const PRIMITIVES_STYLESHEET = join(process.cwd(), 'projects/shared-ui/src/styles/primitives.css');

/** Every class the shared-ui primitives render that carries styles (state hooks such as `--busy` carry none). */
const PRIMITIVE_CLASSES = [
  'tal-visually-hidden',
  'tal-display',
  'tal-on-night',
  'tal-button',
  'tal-button--primary',
  'tal-button--secondary',
  'tal-button--ghost',
  'tal-button--destructive',
  'tal-button--size-lg',
  'tal-button--fluid',
  'tal-button__spinner',
  'tal-card',
  'tal-card--elevated',
  'tal-card__content',
  'tal-input-field',
  'tal-input-field__label',
  'tal-input-field__box',
  'tal-input-field__icon',
  'tal-input',
  'tal-input-field__hint',
  'tal-input-field__error',
  'tal-status-chip',
  'tal-status-chip--new',
  'tal-status-chip--success',
  'tal-status-chip--warning',
  'tal-status-chip--error',
  'tal-status-chip--info',
  'tal-status-chip--neutral',
  'tal-spinner',
  'tal-spinner__indicator',
  'tal-state',
  'tal-state--empty',
  'tal-state--error',
  'tal-logo',
  'tal-floor-tiles',
  'tal-order-ring',
  'tal-plate',
  'tal-stage-line',
  'tal-switch',
  'tal-switch__track',
  'tal-fixed-number__digit',
  'tal-slide',
  'tal-slide--success',
  'tal-slide__thumb',
  'tal-ticket',
  'tal-ticket--on-canvas',
  'tal-ticket--torn',
  'tal-ticket__piece',
  'tal-ticket__tear',
  'tal-strip',
  'tal-dialog-backdrop',
  'tal-dialog-panel',
  'tal-sheet-panel',
] as const;

function definesClass(css: string, className: string): boolean {
  return new RegExp(`\\.${className}(?![\\w-])[^{]*\\{`).test(css);
}

describe('shared-ui primitives stylesheet', () => {
  it('exists in shared-ui', () => {
    expect(existsSync(PRIMITIVES_STYLESHEET)).toBe(true);
  });

  it('styles every primitive the shared-ui components render', () => {
    const css = readFileSync(PRIMITIVES_STYLESHEET, 'utf8');

    expect(PRIMITIVE_CLASSES.filter((className) => !definesClass(css, className))).toEqual([]);
  });

  it('sizes buttons from the app-set touch targets, so an app can raise its primary action (DESIGN.md 8.1)', () => {
    const css = readFileSync(PRIMITIVES_STYLESHEET, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const minHeight = (selector: string): string | undefined =>
      new RegExp(`\\.${selector}\\s*\\{[^}]*?min-height:\\s*([^;]+);`).exec(css)?.[1]?.trim();

    expect(minHeight('tal-button')).toBe('var(--tal-touch-target)');
    expect(minHeight('tal-button--size-lg')).toBe('var(--tal-touch-target-lg)');
  });

  it('reads only semantic --tal-* variables: no literal colour and no app theme token', () => {
    const css = readFileSync(PRIMITIVES_STYLESHEET, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

    expect(css.match(/#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/gi) ?? []).toEqual([]);
    expect((css.match(/var\(\s*--[\w-]+/g) ?? []).filter((use) => !/var\(\s*--tal-/.test(use))).toEqual([]);
  });
});
