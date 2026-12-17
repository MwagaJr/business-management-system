import { Locator, Page, expect, test as base } from '@playwright/test';

export const PASSWORD = 'Password123!';

export const ROLES = {
  superadmin: 'superadmin@meridian.test',
  admin: 'admin@meridian.test',
  finance: 'finance@meridian.test',
  hr: 'hr@meridian.test',
  sales: 'sales@meridian.test',
  inventory: 'inventory@meridian.test',
  viewer: 'viewer@meridian.test',
} as const;
export type Role = keyof typeof ROLES;

export const stateFile = (role: Role) => `e2e/.auth/${role}.json`;

/** A short unique suffix so parallel or repeated runs never collide. */
export const stamp = () => Date.now().toString(36).slice(-5).toUpperCase();

/**
 * Test fixture that fails a test on any uncaught page error, console error or
 * server error (5xx). Expected 4xx responses (validation, conflicts) are fine.
 */
export function watch(page: Page, problems: string[]): Page {
  page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) problems.push(`console: ${m.text()}`);
  });
  page.on('response', (r) => {
    if (r.status() >= 500 && r.url().includes('/api/')) problems.push(`${r.status()} ${r.request().method()} ${r.url()}`);
  });
  return page;
}

export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      watch(page, problems);
      await use(problems);
      expect(problems, 'browser errors or 5xx responses').toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

/** Sign in through the form (for tests about signing in; others reuse saved sessions). */
export async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

export const dialog = (page: Page) => page.getByRole('dialog');

/** Pick an option in a Material select identified by its label. */
export async function choose(scope: Page | Locator, label: string, option: string | RegExp): Promise<void> {
  await scope.getByRole('combobox', { name: label }).click();
  const page = 'page' in scope ? scope.page() : scope;
  await page.getByRole('option', { name: option }).first().click();
}

/** Text of the snackbar shown after an action. */
export const toast = (page: Page) => page.locator('mat-snack-bar-container').last();

/** Confirm the app's confirmation dialog. */
export async function confirm(page: Page, button: string | RegExp): Promise<void> {
  await dialog(page).getByRole('button', { name: button }).click();
  // The action runs once the dialog has closed. Until then the modal hides the page
  // from role queries, so a "row is gone" check would pass vacuously.
  await expect(dialog(page)).toHaveCount(0);
}

/** The table row containing some text. */
export const row = (page: Page, text: string) => page.getByRole('row').filter({ hasText: text });
