import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';

/**
 * Source scan (design D5, ADR-0002, constitution Principle III): the `core-*` libraries are shared by every app,
 * so their production source names no Customer concept, route, API path or error code. Each app supplies those.
 *
 * Specs are not scanned: they configure the libraries with example app values (such as the Customer's `/api/me`).
 */
const workspaceRoot = process.cwd();
const coreLibraries = readdirSync(join(workspaceRoot, 'projects')).filter((name) => name.startsWith('core-'));

const customerVocabulary: readonly { readonly rule: string; readonly pattern: RegExp }[] = [
  { rule: 'Customer', pattern: /customer/i },
  { rule: 'Restaurant', pattern: /restaurant/i },
  { rule: 'Cart', pattern: /\bcart|cart[A-Z]|Cart/ },
  { rule: 'Checkout', pattern: /checkout/i },
  // Word-start "order" catches Order, Orders, OrderNotFound and the orderStatusPollMs / orderListPollMs keys.
  { rule: 'Order', pattern: /\border/i },
  { rule: 'Menu', pattern: /\bmenu\b/i },
  { rule: 'Onboarding', pattern: /onboarding/i },
  { rule: 'Customer profile error code', pattern: /Profile(NotCreated|AlreadyExists)|InvalidCustomerProfile/ },
  { rule: 'Customer catalog error code', pattern: /ProductUnavailable|InvalidQuantity|ConcurrencyConflict/ },
  { rule: 'Customer API path', pattern: /\/api\/me\b/ },
];

function productionSources(library: string): string[] {
  const root = join(workspaceRoot, 'projects', library, 'src');
  return readdirSync(root, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.ts') && !path.endsWith('.spec.ts'))
    .map((path) => join(root, path));
}

describe('core-* neutrality', () => {
  it('scans every core-* library', () => {
    expect(coreLibraries).toEqual(expect.arrayContaining(['core-auth', 'core-config', 'core-http']));
  });

  it('no Customer domain name, route, API path or error code remains in core-* production source', () => {
    const violations = coreLibraries.flatMap(productionSources).flatMap((file) =>
      readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, index) =>
          customerVocabulary
            .filter(({ pattern }) => pattern.test(line))
            .map(({ rule }) => `${relative(workspaceRoot, file)}:${index + 1} ${rule}`),
        ),
    );

    expect(violations).toEqual([]);
  });
});
