import { Page } from '@playwright/test';
import { choose, confirm, dialog, expect, stamp, stateFile, test, toast } from './support';

test.use({ storageState: stateFile('inventory') });

const kpi = (page: Page, label: string) =>
  page.locator('app-stat-card').filter({ has: page.locator('.label', { hasText: new RegExp(`^${label}$`) }) });

async function move(page: Page, kind: string, quantity: string, extra: { unitCost?: string; note?: string } = {}) {
  await page.getByRole('button', { name: 'Record movement' }).click();
  const form = dialog(page);
  await form.getByRole('radio', { name: kind }).click();
  await form.getByLabel(/Quantity|Change/).fill(quantity);
  if (extra.unitCost) await form.getByLabel('Unit cost').fill(extra.unitCost);
  if (extra.note) await form.getByLabel(/Notes|Reason/).fill(extra.note);
  return form;
}

test('inventory keeps a stock ledger with weighted average cost and guards deletions', async ({ page }) => {
  const sku = `E2E-${stamp()}`;
  const name = `E2E Label Printer ${sku}`;

  await test.step('create a product with opening stock', async () => {
    await page.goto('/inventory/products');
    await page.getByRole('button', { name: 'New product' }).click();
    const form = dialog(page);
    await form.getByLabel('SKU').fill(sku);
    await form.getByLabel('Name', { exact: true }).fill(name);
    await choose(form, 'Category', /Office/);
    await form.getByLabel('Unit cost').fill('10');
    await form.getByLabel('Selling price').fill('15');
    await form.getByLabel('Reorder level').fill('5');
    await form.getByLabel('Opening quantity').fill('20');
    await form.getByRole('button', { name: 'Save' }).click();

    await expect(page).toHaveURL(/\/inventory\/products\/\d+$/);
    await expect(kpi(page, 'On hand').locator('.value')).toHaveText('20 pcs');
  });
  const productUrl = new URL(page.url()).pathname;

  await test.step('a duplicate SKU is rejected on the field', async () => {
    await page.goto('/inventory/products');
    await page.getByRole('button', { name: 'New product' }).click();
    await dialog(page).getByLabel('SKU').fill(sku);
    await dialog(page).getByLabel('Name', { exact: true }).fill('Duplicate');
    await choose(dialog(page), 'Category', /Office/);
    await dialog(page).getByLabel('Unit cost').fill('1');
    await dialog(page).getByLabel('Selling price').fill('1');
    await dialog(page).getByRole('button', { name: 'Save' }).click();
    await expect(dialog(page).getByText('The SKU has already been taken.')).toBeVisible();
    await dialog(page).getByRole('button', { name: 'Cancel' }).click();
  });

  await test.step('a purchase updates stock and the weighted average cost', async () => {
    await page.goto(productUrl);
    const form = await move(page, 'Purchase', '10', { unitCost: '13' });
    await form.getByRole('button', { name: 'Record movement' }).click();
    // (20 × $10 + 10 × $13) / 30 = $11.00
    await expect(kpi(page, 'On hand').locator('.value')).toHaveText('30 pcs');
    await expect(kpi(page, 'Average cost').locator('.value')).toHaveText('$11.00');
  });

  await test.step('a sale reduces stock; overselling is blocked before it is sent', async () => {
    let form = await move(page, 'Sale', '5', { note: 'Counter sale' });
    await form.getByRole('button', { name: 'Record movement' }).click();
    await expect(kpi(page, 'On hand').locator('.value')).toHaveText('25 pcs');
    await expect(page.getByRole('row').filter({ hasText: 'Counter sale' })).toBeVisible();

    form = await move(page, 'Sale', '100');
    await expect(form.getByRole('button', { name: 'Record movement' })).toBeDisabled();
    await form.getByRole('button', { name: 'Cancel' }).click();
  });

  await test.step('a count adjustment needs a reason', async () => {
    const form = await move(page, 'Count adjustment', '-2');
    await form.getByRole('button', { name: 'Record movement' }).click();
    await expect(form.getByText('Explain why the count is being adjusted.')).toBeVisible();
    await form.getByRole('button', { name: 'Cancel' }).click();
  });

  await test.step('a product with stock cannot be deleted', async () => {
    await page.getByRole('button', { name: 'Delete' }).click();
    await confirm(page, 'Delete product');
    await expect(toast(page)).toContainText('still has 25 pcs in stock');
    await expect(page).toHaveURL(productUrl);
  });

  await test.step('write off the rest, then delete', async () => {
    const form = await move(page, 'Damage / loss', '25', { note: 'E2E clean-up' });
    await form.getByRole('button', { name: 'Record movement' }).click();
    await expect(kpi(page, 'On hand').locator('.value')).toHaveText('0 pcs');

    await page.getByRole('button', { name: 'Delete' }).click();
    await confirm(page, 'Delete product');
    await expect(page).toHaveURL(/\/inventory\/products$/);
    await expect(toast(page)).toContainText(`${name} was deleted.`);
  });
});
