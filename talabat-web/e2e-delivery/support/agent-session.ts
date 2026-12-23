import { expect, type Page } from '@playwright/test';

import { DELIVERY_SPA_URL, IDENTITY_ORIGIN } from './topology';

const SENSITIVE_QUERY_KEYS = ['code', 'state', 'session_state'] as const;

/**
 * Signs the test agent in through the real Identity login (PKCE, design D5). The app has no login screen of its own:
 * opening a guarded route makes `authGuard` start the redirect, and the callback returns to that route.
 * Tokens stay in memory, so the suite moves between screens with the bottom navigation, never `page.goto`.
 */
export async function signInAsAgent(page: Page, email: string, password: string): Promise<void> {
  await page.goto(`${DELIVERY_SPA_URL}/queue`);
  await page.waitForURL((url) => url.origin === IDENTITY_ORIGIN && url.pathname === '/auth/login');

  await page.locator('#Input_Email').fill(email);
  await page.locator('#Input_Password').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await page.waitForURL((url) => url.origin === DELIVERY_SPA_URL && url.pathname === '/queue');
  const url = new URL(page.url());
  for (const key of SENSITIVE_QUERY_KEYS) {
    expect(url.searchParams.has(key), `callback URL still contains '${key}'`).toBe(false);
  }
  await expect(page.getByRole('heading', { name: 'Queue', level: 1 })).toBeVisible();
}

/** Moves with the app's bottom navigation (keeps the in-memory session). */
export async function openTab(page: Page, label: 'Work' | 'Delivery' | 'History', path: string): Promise<void> {
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: label }).click();
  await page.waitForURL((url) => url.origin === DELIVERY_SPA_URL && url.pathname === path);
}
