import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Source scan of the Delivery app (specs/008 test catalogue 18; DESIGN.md sections 2, 6, 7 and 8.1; ADR-0003). Both
 * apps have the Otlob palette, each app sets its own action colour, no direction A name or value is left, and every
 * layout rule is a logical (RTL-ready) one. A removed or invented Tailwind utility fails silently, so templates in
 * .ts/.html are scanned as well as stylesheets.
 */
const workspaceRoot = process.cwd();
const deliveryRoot = 'projects/delivery/src';
const deliveryStylesheet = join(workspaceRoot, deliveryRoot, 'styles.css');
const customerStylesheet = join(workspaceRoot, 'projects/customer/src/styles.css');
const scannedExtensions = ['.css', '.ts', '.html'];

/** What the Otlob look replaced (ADR-0003). The old values are listed because a copied hex would survive a rename. */
const DIRECTION_A: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  {
    rule: 'direction A token',
    pattern: /(?<![\w-])(?:--color|bg|text|border|ring|fill|stroke|outline|divide)-(?:cream|sand|muted|clay|clay-ink|saffron-ink|open|open-ink|action-tint|action-line)(?![\w-])/,
  },
  { rule: 'direction A font', pattern: /Fraunces/i },
  {
    rule: 'direction A colour',
    pattern: /#(?:f6efe4|2a1b14|4a3329|8e1b3a|731530|f5e3e7|e7bcc6|c8553d|a63a24|e9b44c|7d5a12|eadfcf|ddd0bd|8a7a6e|6e5f54|3d7a57|356c4d)\b|rgb\(\s*42[\s,]+27[\s,]+20\b/i,
  },
];

const bannedPatterns: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  { rule: 'FoodDash token', pattern: /-food\b|\bfood-[a-z]/ },
  { rule: 'Poppins', pattern: /Poppins/i },
  { rule: 'DM Sans', pattern: /DM[\s+]Sans/i },
  { rule: 'Roboto Mono (FoodDash mono font)', pattern: /Roboto[\s+]Mono/i },
  { rule: 'banned red #DC2626', pattern: /#dc2626\b|rgb\(\s*220[\s,]+38[\s,]+38\b/i },
  { rule: 'Google Fonts (fonts are self-hosted)', pattern: /fonts\.googleapis\.com/ },
  { rule: 'gradient', pattern: /linear-gradient|radial-gradient|\bbg-gradient-/ },
  { rule: 'teal (a second action colour)', pattern: /\bteal\b/i },
  ...DIRECTION_A,
  {
    rule: 'physical direction utility',
    pattern:
      /(?<![\w-])-?(?:pl|pr|ml|mr|left|right|border-[lr]|rounded-[lr]|rounded-[tb][lr]|scroll-[mp][lr]|inset-[lr])-[\w[(]|(?<![\w-])(?:text|float|clear)-(?:left|right)\b/,
  },
  {
    rule: 'physical direction property',
    pattern:
      /\b(?:margin|padding|border)-(?:left|right)\b|(?:^|[\s;{])(?:left|right)\s*:|text-align:\s*(?:left|right)|safe-area-inset-(?:left|right)/,
  },
];

function sourceFiles(root: string): string[] {
  return readdirSync(join(workspaceRoot, root), { recursive: true, encoding: 'utf8' })
    .filter((path) => scannedExtensions.some((extension) => path.endsWith(extension)))
    .filter((path) => !path.endsWith('.spec.ts'))
    .map((path) => join(workspaceRoot, root, path));
}

function violations(files: readonly string[], patterns: typeof bannedPatterns): string[] {
  return files.flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        patterns
          .filter(({ pattern }) => pattern.test(line))
          .map(({ rule }) => `${relative(workspaceRoot, file)}:${index + 1} ${rule}`),
      ),
  );
}

/** The `--name: value` pairs declared inside a stylesheet's `@theme { ... }` block. */
function themeTokens(stylesheet: string): Record<string, string> {
  const css = readFileSync(stylesheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const block = /@theme\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
  return Object.fromEntries(
    [...block.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((match) => [match[1] ?? '', (match[2] ?? '').trim()]),
  );
}

/** The palette table of DESIGN.md §2, the source of truth for every colour value. */
function designPalette(): Record<string, string> {
  const design = readFileSync(join(workspaceRoot, 'DESIGN.md'), 'utf8');
  const section = design.slice(design.indexOf('## 2. Colour'), design.indexOf('### 2.1'));
  return Object.fromEntries(
    [...section.matchAll(/^\| `([\w-]+)` \| `(#[0-9A-F]{6})` \|/gm)].map((match) => [
      `--color-${match[1] ?? ''}`,
      (match[2] ?? '').toLowerCase(),
    ]),
  );
}

/** The colour a custom property ends up with, following `var(--other)`. */
function resolvedColour(stylesheet: string, name: string): string {
  const css = readFileSync(stylesheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const value = new RegExp(`(?:^|[;{\\s])${name}\\s*:\\s*([^;]+);`).exec(css)?.[1]?.trim() ?? '';
  const next = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  return next ? resolvedColour(stylesheet, next) : value.toLowerCase();
}

describe('Delivery design tokens', () => {
  const files = sourceFiles(deliveryRoot);

  it('scans the Delivery sources', () => {
    expect(files.length).toBeGreaterThan(10);
  });

  it('has no FoodDash token, banned font, banned red, gradient, second action colour or physical direction', () => {
    expect(violations(files, bannedPatterns)).toEqual([]);
  });

  it('hard-codes no colour outside the stylesheet that defines the tokens', () => {
    const hex = [{ rule: 'hard-coded hex colour', pattern: /#[0-9a-f]{3,8}\b/i }];

    expect(violations(files.filter((file) => file !== deliveryStylesheet), hex)).toEqual([]);
  });

  it('uses exactly the tokens of the Customer app', () => {
    const delivery = themeTokens(deliveryStylesheet);

    expect(Object.keys(delivery).length).toBeGreaterThan(20);
    expect(delivery).toEqual(themeTokens(customerStylesheet));
  });

  it('gives every colour of DESIGN.md §2 its documented value, in both apps', () => {
    const palette = designPalette();

    expect(Object.keys(palette).length).toBeGreaterThan(25);
    expect(themeTokens(deliveryStylesheet)).toMatchObject(palette);
    expect(themeTokens(customerStylesheet)).toMatchObject(palette);
  });

  it('gives both apps the spacing and the corners of DESIGN.md §4', () => {
    expect(themeTokens(deliveryStylesheet)).toMatchObject({
      '--spacing': '0.25rem',
      '--radius-tal-xs': '9px',
      '--radius-tal-sm': '13px',
      '--radius-tal-md': '16px',
      '--radius-tal-lg': '20px',
      '--radius-tal-xl': '28px',
    });
  });

  it('gives the shared parts the same colours in both apps, apart from the action and destructive roles', () => {
    const semantic = (stylesheet: string): Record<string, string> => {
      const css = readFileSync(stylesheet, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      return Object.fromEntries(
        [...css.matchAll(/(--tal-(?:color|chip|ring|radius|shadow|focus)-[\w-]+)\s*:\s*([^;]+);/g)]
          .map((match) => [match[1] ?? '', (match[2] ?? '').trim()])
          .filter(([name]) => !/^--tal-color-(?:action|destructive)(?:-hover)?$/.test(name ?? '')),
      );
    };

    expect(Object.keys(semantic(deliveryStylesheet)).length).toBeGreaterThan(40);
    expect(semantic(deliveryStylesheet)).toEqual(semantic(customerStylesheet));
  });

  it('paints the main button hibiscus in the Customer app and plum in the Delivery app', () => {
    const roles = (stylesheet: string): Record<string, string> =>
      Object.fromEntries(
        ['action', 'action-hover', 'destructive', 'danger'].map((role) => [
          role,
          resolvedColour(stylesheet, `--tal-color-${role}`),
        ]),
      );

    expect(roles(customerStylesheet)).toEqual({
      action: '#b5123e',
      'action-hover': '#7e0a2b',
      destructive: '#2a0f22',
      danger: '#b5123e',
    });
    expect(roles(deliveryStylesheet)).toEqual({
      action: '#2a0f22',
      'action-hover': '#53294a',
      destructive: '#b5123e',
      danger: '#b5123e',
    });
    for (const stylesheet of [customerStylesheet, deliveryStylesheet]) {
      expect(themeTokens(stylesheet)['--color-action']).toBe('var(--tal-color-action)');
    }
  });
});
