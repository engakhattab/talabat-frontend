import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Source scan (ADR-0003): FoodDash and direction A are gone and Otlob in talabat-web/DESIGN.md is the only design
 * reference. A removed Tailwind token fails silently (the utility simply stops existing), so the scan
 * covers templates in .ts/.html as well as stylesheets.
 */
const workspaceRoot = process.cwd();
const scannedRoots = ['projects/customer/src', 'projects/shared-ui/src'];
const scannedExtensions = ['.css', '.ts', '.html'];

const bannedPatterns: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  // Matches `food-*` tokens and the bare `rounded-food` / `--radius-food`, not the word "food" in a sentence (board 62).
  { rule: 'FoodDash token', pattern: /-food\b|\bfood-[a-z]/ },
  { rule: 'Poppins', pattern: /Poppins/i },
  { rule: 'DM Sans', pattern: /DM[\s+]Sans/i },
  { rule: 'Roboto Mono (FoodDash mono font)', pattern: /Roboto[\s+]Mono/i },
  { rule: 'banned red #DC2626', pattern: /#dc2626\b|rgb\(\s*220[\s,]+38[\s,]+38\b/i },
  { rule: 'Google Fonts (fonts are self-hosted)', pattern: /fonts\.googleapis\.com/ },
  {
    rule: 'direction A token',
    pattern: /(?<![\w-])(?:--color|bg|text|border|ring|fill|stroke|outline|divide)-(?:cream|sand|muted|clay|clay-ink|saffron-ink|open|open-ink|action-tint|action-line)(?![\w-])/,
  },
  { rule: 'direction A font', pattern: /Fraunces/i },
  {
    rule: 'direction A colour',
    pattern: /#(?:f6efe4|2a1b14|4a3329|8e1b3a|731530|f5e3e7|e7bcc6|c8553d|a63a24|e9b44c|7d5a12|eadfcf|ddd0bd|8a7a6e|6e5f54|3d7a57|356c4d)\b|rgb\(\s*42[\s,]+27[\s,]+20\b/i,
  },
  { rule: 'gradient', pattern: /linear-gradient|radial-gradient|\bbg-gradient-/ },
];

function sourceFiles(root: string): string[] {
  return readdirSync(join(workspaceRoot, root), { recursive: true, encoding: 'utf8' })
    .filter((path) => scannedExtensions.some((extension) => path.endsWith(extension)))
    .filter((path) => !path.endsWith('design-tokens.spec.ts'))
    .map((path) => join(workspaceRoot, root, path));
}

describe('design tokens', () => {
  it('design tokens: no FoodDash or direction A token, font or colour remains in any stylesheet', () => {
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
