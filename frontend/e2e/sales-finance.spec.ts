import { Browser, Page } from '@playwright/test';
import { choose, confirm, dialog, expect, row, stamp, stateFile, test, toast, watch } from './support';

/** A page signed in as another role, inside the same test. */
async function as(browser: Browser, role: 'sales' | 'finance', problems: string[]): Promise<Page> {
  const context = await browser.newContext({ storageState: stateFile(role), colorScheme: 'light' });
  return watch(await context.newPage(), problems);
}

test('sales adds a customer, finance bills them, and the revenue shows on the customer', async ({ browser, problems }) => {
  const id = stamp();
  const company = `E2E Holdings ${id}`;
  const description = `E2E retainer ${id}`;
  const sales = await as(browser, 'sales', problems);
  const finance = await as(browser, 'finance', problems);

  await test.step('sales: invalid email is rejected, then the customer is created', async () => {
    await sales.goto('/customers');
    await sales.getByRole('button', { name: 'New customer' }).click();
    await dialog(sales).getByLabel('Company name').fill(company);
    await dialog(sales).getByLabel('Contact person').fill('Dana Quill');
    await dialog(sales).getByLabel('Email').fill('not-an-email');
    await dialog(sales).getByRole('button', { name: 'Create customer' }).click();
    await expect(dialog(sales).getByText('Enter a valid email address.')).toBeVisible();

    await dialog(sales).getByLabel('Email').fill(`dana.${id.toLowerCase()}@e2e-holdings.test`);
    await dialog(sales).getByLabel('City').fill('Portland');
    await dialog(sales).getByRole('button', { name: 'Create customer' }).click();
    await expect(toast(sales)).toContainText(/was added \(CUS-\d+\)/);
  });

  await test.step('sales: transactions are read-only', async () => {
    await sales.goto('/finance/transactions');
    await expect(sales.getByRole('heading', { name: 'Transactions' })).toBeVisible();
    await expect(sales.getByRole('button', { name: 'Record transaction' })).toHaveCount(0);
  });

  await test.step('finance: categories in the form follow the transaction type', async () => {
    await finance.goto('/finance/transactions');
    await finance.getByRole('button', { name: 'Record transaction' }).click();
    await dialog(finance).getByRole('radio', { name: 'Expense' }).click();
    await dialog(finance).getByRole('combobox', { name: 'Category' }).click();
    await expect(finance.getByRole('option', { name: 'Rent' })).toBeVisible();
    await expect(finance.getByRole('option', { name: 'Consulting' })).toHaveCount(0);
    await finance.keyboard.press('Escape');
    await dialog(finance).getByRole('button', { name: 'Cancel' }).click();
  });

  await test.step('finance: record income linked to the customer', async () => {
    await finance.getByRole('button', { name: 'Record transaction' }).click();
    const form = dialog(finance);
    await form.getByLabel('Amount').fill('1250.50');
    await choose(form, 'Category', 'Consulting');
    await choose(form, 'Payment method', 'Bank Transfer');
    await form.getByLabel('Description').fill(description);
    await form.getByLabel('Customer (optional)').fill(company.slice(0, 12));
    await finance.getByRole('option', { name: new RegExp(company) }).click();
    await form.getByRole('button', { name: 'Record' }).click();
    await expect(toast(finance)).toContainText(/TRX-\d{4}-\d+ recorded/);

    await finance.goto(`/finance/transactions?search=${encodeURIComponent(description)}`);
    await expect(row(finance, description)).toContainText(company);
    await expect(row(finance, description)).toContainText('+$1,250.50');
  });

  await test.step('finance: edit the amount', async () => {
    await row(finance, description).getByRole('button', { name: 'Transaction actions' }).click();
    await finance.getByRole('menuitem', { name: 'Edit' }).click();
    await dialog(finance).getByLabel('Amount').fill('1300');
    await dialog(finance).getByRole('button', { name: 'Save changes' }).click();
    await expect(row(finance, description)).toContainText('+$1,300.00');
  });

  await test.step('the customer page shows the transaction', async () => {
    await row(finance, description).getByRole('link', { name: company }).click();
    await expect(finance).toHaveURL(/\/customers\/\d+$/);
    await expect(finance.getByText(description)).toBeVisible();
  });

  await test.step('finance: delete the transaction', async () => {
    await finance.goto(`/finance/transactions?search=${encodeURIComponent(description)}`);
    await row(finance, description).getByRole('button', { name: 'Transaction actions' }).click();
    await finance.getByRole('menuitem', { name: 'Delete' }).click();
    await confirm(finance, 'Delete');
    await expect(row(finance, description)).toHaveCount(0);
  });

  await test.step('sales: delete the customer', async () => {
    await sales.goto(`/customers?search=${encodeURIComponent(company)}`);
    await sales.getByRole('link', { name: company }).click();
    await sales.getByRole('button', { name: 'Delete' }).click();
    await confirm(sales, 'Delete customer');
    await expect(sales).toHaveURL(/\/customers$/);
    await expect(toast(sales)).toContainText(`${company} was deleted.`);
  });
});

test.describe('finance reports', () => {
  test.use({ storageState: stateFile('finance') });

  test('previews the financial report and downloads PDF and Excel files', async ({ page }) => {
    await page.goto('/reports');
    await expect(page.getByRole('heading', { name: 'Financial Report' })).toBeVisible();

    const pdf = page.waitForEvent('download');
    await page.getByRole('button', { name: 'PDF' }).click();
    expect((await pdf).suggestedFilename()).toMatch(/\.pdf$/);

    const xlsx = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Excel' }).click();
    expect((await xlsx).suggestedFilename()).toMatch(/\.xlsx$/);
  });

  test('rejects a zero amount on the field', async ({ page }) => {
    await page.goto('/finance/transactions');
    await page.getByRole('button', { name: 'Record transaction' }).click();
    await dialog(page).getByLabel('Amount').fill('0');
    await dialog(page).getByRole('button', { name: 'Record' }).click();
    await expect(dialog(page).getByText('Amount must be at least 0.01.')).toBeVisible();
  });
});
