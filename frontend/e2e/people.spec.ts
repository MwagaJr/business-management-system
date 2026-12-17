import { choose, confirm, dialog, expect, stamp, stateFile, test, toast } from './support';

test.use({ storageState: stateFile('hr') });

test('HR runs the employee lifecycle, with validation and the department rules', async ({ page }) => {
  const id = stamp();
  const dept = `E2E Dept ${id}`;
  const email = `e2e.${id.toLowerCase()}@northbridge-supplies.test`;

  await test.step('create a department; a duplicate code is rejected on the field', async () => {
    await page.goto('/departments');
    await page.getByRole('button', { name: 'New department' }).click();
    await dialog(page).getByLabel('Code').fill(`E${id}`);
    await dialog(page).getByLabel('Name', { exact: true }).fill(dept);
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(toast(page)).toContainText(`${dept} was created.`);

    await page.getByRole('button', { name: 'New department' }).click();
    await dialog(page).getByLabel('Code').fill(`E${id}`);
    await dialog(page).getByLabel('Name', { exact: true }).fill(`${dept} copy`);
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(dialog(page).getByText('The code has already been taken.')).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  });

  await test.step('the employee form validates before sending', async () => {
    await page.goto('/employees/new');
    await page.getByRole('button', { name: /Create employee|Save changes/ }).click();
    await expect(page.getByText('First name is required.')).toBeVisible();
    await expect(page).toHaveURL(/\/employees\/new$/);
  });

  await test.step('add an employee', async () => {
    await page.getByLabel('First name').fill('Erin');
    await page.getByLabel('Last name').fill(`Tester ${id}`);
    await page.getByLabel('Email').fill(email);
    await choose(page, 'Department', dept);
    await page.getByLabel('Job title').fill('QA Analyst');
    await page.getByLabel('Annual salary').fill('64000');
    await page.getByRole('button', { name: /Create employee|Save changes/ }).click();

    await expect(page).toHaveURL(/\/employees\/\d+$/);
    await expect(toast(page)).toContainText(/was added \(EMP-\d+\)/);
    await expect(page.getByRole('heading', { name: `Erin Tester ${id}` })).toBeVisible();
  });

  await test.step('terminate them with an end date', async () => {
    await page.getByRole('link', { name: 'Edit' }).or(page.getByRole('button', { name: 'Edit' })).first().click();
    await choose(page, 'Status', 'Terminated');
    const today = new Date();
    await page.getByLabel('Termination date').fill(`${today.getMonth() + 1}/${today.getDate()}/${today.getFullYear()}`);
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page).toHaveURL(/\/employees\/\d+$/);
    await expect(page.getByText('Terminated').first()).toBeVisible();
  });

  await test.step('a department with employees cannot be deleted', async () => {
    await page.goto('/departments');
    const card = page.locator('article').filter({ hasText: dept });
    await card.getByRole('button', { name: 'Department actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await confirm(page, 'Delete');
    await expect(toast(page)).toContainText('Reassign them to another department first.');
  });

  await test.step('delete the employee; the archived record still keeps the department', async () => {
    await page.goto(`/employees?search=${encodeURIComponent(`Tester ${id}`)}`);
    await page.getByRole('link', { name: `Erin Tester ${id}` }).click();
    await page.getByRole('button', { name: 'Delete' }).click();
    await confirm(page, 'Delete employee');
    await expect(page).toHaveURL(/\/employees$/);

    await page.goto('/departments');
    await page.locator('article').filter({ hasText: dept }).getByRole('button', { name: 'Department actions' }).click();
    await page.getByRole('menuitem', { name: 'Delete' }).click();
    await confirm(page, 'Delete');
    await expect(toast(page)).toContainText('archived employee record');
  });
});

test('HR can create and delete a department that has no history', async ({ page }) => {
  const name = `E2E Empty ${stamp()}`;
  await page.goto('/departments');
  await page.getByRole('button', { name: 'New department' }).click();
  await dialog(page).getByLabel('Code').fill(name.slice(-5));
  await dialog(page).getByLabel('Name', { exact: true }).fill(name);
  await dialog(page).getByRole('button', { name: 'Save' }).click();

  const card = page.locator('article').filter({ hasText: name });
  await card.getByRole('button', { name: 'Department actions' }).click();
  await page.getByRole('menuitem', { name: 'Delete' }).click();
  await confirm(page, 'Delete');
  await expect(toast(page)).toContainText(`${name} was deleted.`);
  await expect(card).toHaveCount(0);
});
