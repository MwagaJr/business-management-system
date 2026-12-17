import { ROLES, Role, expect, stateFile, test } from './support';

/**
 * Every role: the sidebar shows exactly the modules the role may use, each of those
 * pages renders (no errors, no "Access denied"), and a page outside the role is refused.
 */
const EXPECTED_NAV: Record<Role, string[]> = {
  superadmin: ['Dashboard', 'Employees', 'Departments', 'Customers', 'Overview', 'Transactions', 'Products', 'Reports', 'Users', 'Roles & permissions', 'Activity log', 'Settings'],
  admin: ['Dashboard', 'Employees', 'Customers', 'Transactions', 'Products', 'Reports', 'Users', 'Settings'],
  finance: ['Dashboard', 'Customers', 'Overview', 'Transactions', 'Categories', 'Reports'],
  hr: ['Dashboard', 'Employees', 'Departments', 'Reports'],
  sales: ['Dashboard', 'Customers', 'Transactions', 'Products', 'Reports'],
  inventory: ['Dashboard', 'Products', 'Stock movements', 'Valuation', 'Reports'],
  viewer: ['Dashboard', 'Employees', 'Customers', 'Transactions', 'Products', 'Reports'],
};

const NOT_IN_NAV: Partial<Record<Role, string[]>> = {
  finance: ['Employees', 'Products', 'Users'],
  hr: ['Customers', 'Transactions', 'Products', 'Users'],
  sales: ['Employees', 'Users', 'Settings'],
  inventory: ['Employees', 'Customers', 'Transactions', 'Users'],
  viewer: ['Users', 'Roles & permissions', 'Settings'],
};

const FORBIDDEN_PAGE: Partial<Record<Role, string>> = {
  finance: '/employees',
  hr: '/finance/transactions',
  sales: '/admin/users',
  inventory: '/customers',
  viewer: '/admin/settings',
};

for (const role of Object.keys(ROLES) as Role[]) {
  test.describe(`${role}`, () => {
    test.use({ storageState: stateFile(role) });

    test('sees the right modules and every one of them loads', async ({ page }) => {
      await page.goto('/');
      const nav = page.getByRole('navigation', { name: 'Main' });
      for (const label of EXPECTED_NAV[role]) await expect(nav.getByRole('link', { name: label, exact: true }).first()).toBeVisible();
      for (const label of NOT_IN_NAV[role] ?? []) await expect(nav.getByRole('link', { name: label, exact: true })).toHaveCount(0);

      const links = await nav.getByRole('link').evaluateAll((els) => els.map((a) => a.getAttribute('href')!));
      expect(links.length).toBeGreaterThan(3);

      for (const href of links) {
        await page.goto(href);
        await expect(page, href).not.toHaveTitle(/Access denied|Page not found/);
        // A page header (or the dashboard greeting) and no error state.
        await expect(page.locator('main h1').first(), href).toBeVisible();
        await expect(page.getByText('Something went wrong'), href).toHaveCount(0);
      }
    });

    if (FORBIDDEN_PAGE[role]) {
      test(`is refused ${FORBIDDEN_PAGE[role]}`, async ({ page }) => {
        await page.goto(FORBIDDEN_PAGE[role]!);
        await expect(page).toHaveTitle(/^Access denied/);
        await expect(page.getByText("You don't have access to this page")).toBeVisible();
      });
    }
  });
}
