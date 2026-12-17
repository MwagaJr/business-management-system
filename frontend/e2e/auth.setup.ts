import { expect, test as setup } from '@playwright/test';
import { ROLES, Role, signIn, stateFile } from './support';

// Sign each demo account in once and save the session cookies, so the tests do not
// run into the login rate limit (5 attempts per minute per account).
for (const role of Object.keys(ROLES) as Role[]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    await signIn(page, ROLES[role]);
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
    await page.context().storageState({ path: stateFile(role) });
  });
}
