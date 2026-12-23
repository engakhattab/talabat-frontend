import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Gate finding G1: DESIGN.md §2.1 text contrast rule — small text needs WCAG AA 4.5:1.
// The Customer ships its own stylesheet plus the shared-ui primitives sheet it imports (design D5).
const css = ['projects/customer/src/styles.css', 'projects/shared-ui/src/styles/primitives.css']
  .map((path) => readFileSync(join(process.cwd(), path), 'utf8'))
  .join('\n');

/** Resolves a custom property to its hex value, following `var(--other)` references. */
function token(name: string): string {
  const match = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6}|var\\((--[\\w-]+)\\))`, 'u').exec(css);
  if (match?.[2]) return token(match[2]);
  if (!match?.[1]) throw new Error(`token ${name} not found in styles.css`);
  return match[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

function chipRule(variant: string): { color: string; background: string } {
  const rule = new RegExp(`\\.tal-status-chip--${variant}\\s*\\{([^}]*)\\}`, 'u').exec(css)?.[1] ?? '';
  const ref = (prop: string): string => {
    const name = new RegExp(`${prop}:\\s*var\\((--[\\w-]+)\\)`, 'u').exec(rule)?.[1];
    if (!name) throw new Error(`.tal-status-chip--${variant} has no ${prop} token`);
    return token(name);
  };
  return { color: ref('color'), background: ref('background') };
}

describe('text contrast (DESIGN.md §2.1)', () => {
  it.each(['success', 'warning', 'error', 'info', 'new', 'neutral'])('status chip "%s" text meets 4.5:1', (variant) => {
    const { color, background } = chipRule(variant);
    expect(contrast(color, background)).toBeGreaterThanOrEqual(4.5);
  });

  it('profile page never puts small "mint" text on soft (4.4:1; use mint-deep)', () => {
    const source = readFileSync(
      join(process.cwd(), 'projects/customer/src/app/features/profile/pages/profile.page.ts'),
      'utf8',
    );
    const classes = [...source.matchAll(/class="([^"]*)"/gu)].map((m) => m[1] ?? '');
    const offenders = classes.filter((c) => /\bbg-soft\b/u.test(c) && /\btext-mint(?![-\w])/u.test(c));
    expect(offenders).toEqual([]);
  });
});
