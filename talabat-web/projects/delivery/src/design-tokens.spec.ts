import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Source scan of the Delivery app (test catalogue T3 #21; DESIGN.md sections 6, 7 and 8.1; ADR-0002). The Delivery
 * operations skin uses the same direction A tokens as the Customer, hibiscus stays the one action colour, and every
 * layout rule is a logical (RTL-ready) one. A removed or invented Tailwind utility fails silently, so templates in
 * .ts/.html are scanned as well as stylesheets.
 */
const workspaceRoot = process.cwd();
const deliveryRoot = 'projects/delivery/src';
const deliveryStylesheet = join(workspaceRoot, deliveryRoot, 'styles.css');
const customerStylesheet = join(workspaceRoot, 'projects/customer/src/styles.css');
const scannedExtensions = ['.css', '.ts', '.html'];

const bannedPatterns: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  { rule: 'FoodDash token', pattern: /\bfood(-[a-z]|\b)/ },
  { rule: 'Poppins', pattern: /Poppins/i },
  { rule: 'DM Sans', pattern: /DM[\s+]Sans/i },
  { rule: 'Roboto Mono (FoodDash mono font)', pattern: /Roboto[\s+]Mono/i },
  { rule: 'banned red #DC2626', pattern: /#dc2626\b|rgb\(\s*220[\s,]+38[\s,]+38\b/i },
  { rule: 'Google Fonts (fonts are self-hosted)', pattern: /fonts\.googleapis\.com/ },
  { rule: 'gradient', pattern: /linear-gradient|radial-gradient|\bbg-gradient-/ },
  { rule: 'teal (a second action colour)', pattern: /\bteal\b/i },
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

  it('uses exactly the direction A tokens of the Customer app', () => {
    const delivery = themeTokens(deliveryStylesheet);

    expect(Object.keys(delivery).length).toBeGreaterThan(20);
    expect(delivery).toEqual(themeTokens(customerStylesheet));
  });
});
