import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Source scan (design D5, ADR-0001): FoodDash is removed and direction A in talabat-web/DESIGN.md is the only
 * design reference. A removed Tailwind token fails silently (the utility simply stops existing), so the scan
 * covers templates in .ts/.html as well as stylesheets.
 */
const workspaceRoot = process.cwd();
const scannedRoots = ['projects/customer/src', 'projects/shared-ui/src'];
const scannedExtensions = ['.css', '.ts', '.html'];

const bannedPatterns: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  // Matches both `food-*` tokens and the bare `rounded-food` / `--radius-food` token.
  { rule: 'FoodDash token', pattern: /\bfood(-[a-z]|\b)/ },
  { rule: 'Poppins', pattern: /Poppins/i },
  { rule: 'DM Sans', pattern: /DM[\s+]Sans/i },
  { rule: 'Roboto Mono (FoodDash mono font)', pattern: /Roboto[\s+]Mono/i },
  { rule: 'banned red #DC2626', pattern: /#dc2626\b|rgb\(\s*220[\s,]+38[\s,]+38\b/i },
  { rule: 'Google Fonts (fonts are self-hosted)', pattern: /fonts\.googleapis\.com/ },
  { rule: 'gradient', pattern: /linear-gradient|radial-gradient|\bbg-gradient-/ },
];

function sourceFiles(root: string): string[] {
  return readdirSync(join(workspaceRoot, root), { recursive: true, encoding: 'utf8' })
    .filter((path) => scannedExtensions.some((extension) => path.endsWith(extension)))
    .filter((path) => !path.endsWith('design-tokens.spec.ts'))
    .map((path) => join(workspaceRoot, root, path));
}

describe('design tokens', () => {
  it('design tokens: no FoodDash token, Poppins or DM Sans reference remains in any stylesheet', () => {
    const files = scannedRoots.flatMap(sourceFiles);
    expect(files.length).toBeGreaterThan(20);

    const violations = files.flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          bannedPatterns
            .filter(({ pattern }) => pattern.test(line))
            .map(({ rule }) => `${relative(workspaceRoot, file)}:${index + 1} ${rule}`),
        ),
    );

    expect(violations).toEqual([]);
  });
});
