import { confirm, dialog, expect, row, signIn, stamp, stateFile, test, toast, watch } from './support';

test.describe('administration', () => {
  test.use({ storageState: stateFile('admin') });

  test('a custom role limits a new user, and deactivation signs them out', async ({ page, browser, problems }) => {
    const id = stamp();
    const roleName = `E2E Auditor ${id}`;
    const email = `auditor.${id.toLowerCase()}@meridian.test`;
    const password = 'Audit0r!Pass';
    const role = page.locator('article').filter({ has: page.getByRole('heading', { name: roleName, exact: true }) });

    await test.step('create a role with three permissions', async () => {
      await page.goto('/admin/roles/new');
      await page.getByLabel('Role name').fill(roleName);
      for (const permission of ['dashboard.view', 'customers.view', 'reports.view']) {
        await page.getByRole('checkbox', { name: new RegExp(permission.replace('.', '\\.')) }).check();
      }
      await expect(page.getByText('3 of 30 permissions selected')).toBeVisible();
      await page.getByRole('button', { name: 'Create role' }).click();
      await expect(page).toHaveURL(/\/admin\/roles$/);
      await expect(role).toContainText('Custom role · 0 users');
    });

    await test.step('invite a user with only that role; a weak password is rejected', async () => {
      await page.goto('/admin/users');
      await page.getByRole('button', { name: 'Invite user' }).click();
      const form = dialog(page);
      await form.getByLabel('Full name').fill(`Audrey Auditor ${id}`);
      await form.getByLabel('Email').fill(email);
      await form.getByLabel('Password', { exact: true }).fill('abc');
      await form.getByLabel('Confirm password').fill('abc');
      await form.getByRole('checkbox', { name: 'Viewer' }).uncheck(); // pre-selected default
      await form.getByRole('checkbox', { name: roleName }).check();
      await form.getByRole('button', { name: 'Create user' }).click();
      await expect(form.getByText('Password must be at least 8 characters.')).toBeVisible();

      await form.getByLabel('Password', { exact: true }).fill(password);
      await form.getByLabel('Confirm password').fill(password);
      await form.getByRole('button', { name: 'Create user' }).click();
      await expect(toast(page)).toContainText('can now sign in');
    });

    // An empty session: new contexts otherwise inherit this file's admin storageState.
    const userContext = await browser.newContext({ storageState: { cookies: [], origins: [] } });
    const user = watch(await userContext.newPage(), problems);

    await test.step('the new user sees only what the role grants', async () => {
      await signIn(user, email, password);
      const nav = user.getByRole('navigation', { name: 'Main' });
      await expect(nav.getByRole('link', { name: 'Customers' })).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Reports' })).toBeVisible();
      await expect(nav.getByRole('link', { name: 'Employees' })).toHaveCount(0);
      await user.goto('/inventory/products');
      await expect(user).toHaveTitle(/^Access denied/);
      await user.goto('/customers');
      await expect(user.getByRole('button', { name: 'New customer' })).toHaveCount(0);
    });

    await test.step('a role in use cannot be deleted', async () => {
      await page.goto('/admin/roles');
      await expect(role.getByRole('button', { name: 'Delete' })).toBeDisabled();
    });

    await test.step('deactivating the user ends their session on the next request', async () => {
      await page.goto(`/admin/users?search=${encodeURIComponent(email)}`);
      await row(page, email).getByRole('button', { name: 'User actions' }).click();
      await page.getByRole('menuitem', { name: 'Deactivate' }).click();
      await confirm(page, 'Deactivate');
      await expect(toast(page)).toContainText('was deactivated');

      // Deactivation deletes the user's server sessions, so they are simply signed out...
      await user.goto('/customers');
      await expect(user).toHaveURL(/\/login\?returnUrl=%2Fcustomers/);

      // ...and signing in again is refused with the reason.
      await signIn(user, email, password);
      await expect(user).toHaveURL(/\/login/);
      await expect(user.getByText(/deactivated/i).first()).toBeVisible();
    });

    await test.step('administrators cannot deactivate or delete themselves', async () => {
      // The signed-in admin's own row offers Edit only: no actions menu at all.
      await page.goto('/admin/users?search=jordan');
      const self = row(page, 'admin@meridian.test');
      await expect(self.getByText('You', { exact: true })).toBeVisible();
      await expect(self.getByRole('button', { name: 'Edit' })).toBeVisible();
      await expect(self.getByRole('button', { name: 'User actions' })).toHaveCount(0);
    });

    await test.step('clean up: delete the user, then the role', async () => {
      await page.goto(`/admin/users?search=${encodeURIComponent(email)}`);
      await row(page, email).getByRole('button', { name: 'User actions' }).click();
      await page.getByRole('menuitem', { name: 'Delete' }).click();
      await confirm(page, 'Delete user');
      await expect(toast(page)).toContainText('was deleted');
      await expect(row(page, email)).toHaveCount(0);

      await page.goto('/admin/roles');
      await role.getByRole('button', { name: 'Delete' }).click();
      await confirm(page, 'Delete role');
      await expect(role).toHaveCount(0);
    });

    await test.step('the activity log recorded it all', async () => {
      await page.goto('/admin/activity');
      await expect(page.getByText(`Created user Audrey Auditor ${id}`)).toBeVisible();
      await expect(page.getByText(`Deleted user Audrey Auditor ${id}`)).toBeVisible();
    });

    await userContext.close();
  });

  test('a settings change shows up across the app and can be undone', async ({ page }) => {
    await page.goto('/admin/settings');
    const field = page.getByLabel('Company name');
    const original = await field.inputValue();
    const brand = page.locator('.brand');

    await field.fill(`Northbridge E2E ${stamp()}`);
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(brand).toContainText('Northbridge E2E');

    await field.fill(original);
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(brand).toContainText(original);
  });
});

test.describe('signing in', () => {
  test('a wrong password keeps the user on the sign-in page with a message', async ({ page }) => {
    await signIn(page, 'viewer@meridian.test', 'not-the-password');
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByRole('alert').or(page.getByText(/credentials/i)).first()).toBeVisible();
  });

  test('a signed-out deep link opens after signing in', async ({ page }) => {
    await page.goto('/customers?search=Jacobi');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fcustomers%3Fsearch%3DJacobi/);
    await page.getByLabel('Email').fill('sales@meridian.test');
    await page.getByLabel('Password', { exact: true }).fill('Password123!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/customers\?search=Jacobi$/);
    await expect(page.getByRole('link', { name: /Jacobi/ }).first()).toBeVisible();
  });

  test('signing out returns to the sign-in page and protects the app again', async ({ page }) => {
    // A fresh session (signing out of a saved one would end it for other tests).
    await page.goto('/login');
    await page.getByRole('button', { name: 'Viewer' }).click(); // demo account shortcut
    await expect(page).not.toHaveURL(/\/login/);

    await page.getByRole('button', { name: /Viewer|Avery/ }).last().click();
    await page.getByRole('menuitem', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login/);

    await page.goto('/customers');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fcustomers/);
  });
});
