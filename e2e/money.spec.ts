import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { addWorkspace, apiAs, day, newUser, signIn } from './helpers';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

/** A business with one project that was never paid for on record, and one that still owes. */
async function business(email: string) {
  const { api, id } = await addWorkspace(email);
  const user_id = (await api.auth.getUser()).data.user!.id;
  for (const { error } of [
    await api.from('workspaces').update({ has_clients: true }).eq('id', id),
    await api.from('projects').insert([
      { workspace_id: id, user_id, name: 'Corner Garage', status: 'delivered', payment_status: 'paid', quoted: 5000 },
      { workspace_id: id, user_id, name: 'Garden Shop', status: 'active', payment_status: 'partial', quoted: 6500, referral_cut: 500 },
    ]),
  ]) if (error) throw error;
  return { api, id, user_id };
}

const panel = (page: Page) => page.getByRole('dialog');

test('payments are recorded, corrected, totalled and downloaded', async ({ page }) => {
  const email = await newUser('Earner');
  const { api } = await business(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube');
  await page.getByRole('complementary').first().getByRole('link', { name: 'Money' }).click();

  await expect(page.getByRole('link', { name: 'Still owed to you R6,000' })).toBeVisible();
  const todo = page.getByRole('list', { name: 'To check' });
  await expect(todo.getByRole('listitem')).toHaveCount(1);
  await expect(todo).toContainText('Paid in full, but no payment is recorded');

  // The quote is filled in already; a wrong amount is never saved.
  await page.getByRole('button', { name: 'Record it: Corner Garage' }).click();
  await expect(panel(page).getByLabel('Amount received (R)')).toHaveValue('5000');
  await panel(page).getByLabel('Amount received (R)').fill('lots');
  await panel(page).getByRole('button', { name: 'Save payment' }).click();
  await expect(panel(page).getByText('Enter an amount, such as 7000')).toBeVisible();
  expect((await api.from('payments').select('id')).data).toEqual([]);
  await panel(page).getByLabel('Amount received (R)').fill('R4,950.50');
  await panel(page).getByLabel('Date received').fill(day());
  await expect(panel(page).getByText(/Tax year 20\d\d\/\d\d/)).toBeVisible();
  await panel(page).getByLabel('Paid into').selectOption('business');
  await panel(page).getByRole('button', { name: 'Save payment' }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(todo).toContainText('Payment is missing: tax treatment, proof of payment');

  // Completing it clears the list. Closing with changes asks first.
  await page.getByRole('button', { name: 'Complete: Corner Garage' }).click();
  await panel(page).getByLabel('Tax treatment').selectOption('undeclared');
  await panel(page).getByLabel('Proof of payment saved').check();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toContainText('without saving');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await panel(page).getByLabel('Reference').fill('=INV-101');
  await panel(page).getByRole('button', { name: 'Save payment' }).click();
  await expect(todo).toHaveCount(0);
  expect((await api.from('payments').select('*, projects(name)')).data).toEqual([
    expect.objectContaining({
      amount: 4950.5, received_on: day(), paid_into: 'business', tax_treatment: 'undeclared', proof_on_file: true, invoice_issued: false,
      reference: '=INV-101', projects: { name: 'Corner Garage' },
    }),
  ]);

  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Download payments for/ }).click()]);
  expect(file.suggestedFilename()).toMatch(/^lumina-cube-payments-20\d\d-\d\d\.csv$/);
  expect(await readFile(await file.path(), 'utf8')).toContain(`'=INV-101,,Corner Garage,4950.50,Business account`);

  // From the project: the last payment settles it, and says so.
  await page.getByRole('list', { name: 'Still owed' }).getByRole('link').click();
  await page.getByRole('button', { name: 'Record a payment' }).click();
  await expect(panel(page).getByLabel('Amount received (R)')).toHaveValue('6000');
  await panel(page).getByRole('button', { name: 'Save payment' }).click();
  await expect(page.getByRole('list', { name: 'Payments' })).toContainText('No dateR6,000');
  await expect(page.getByText('Still owed')).toHaveCount(0);
  await page.getByRole('complementary').first().getByRole('link', { name: 'Money' }).click();
  await page.getByRole('button', { name: 'Mark as paid: Garden Shop' }).click();
  await expect.poll(async () => (await api.from('projects').select('payment_status').eq('name', 'Garden Shop')).data).toEqual([{ payment_status: 'paid' }]);
  await page.getByRole('list', { name: 'Payments without a date' }).getByRole('button').click();
  await panel(page).getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete payment' }).click();
  await expect(page.getByRole('list', { name: 'Payments without a date' })).toHaveCount(0);
  expect((await api.from('payments').select('amount')).data).toEqual([{ amount: 4950.5 }]);
});

test('running costs add up per month', async ({ page }) => {
  const email = await newUser('Spender');
  const { api } = await business(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube/money');
  const costs = page.locator('#costs');
  for (const [name, billing, amount] of [['Hosting', 'monthly', '170'], ['Domain', 'annual', '120'], ['Email', 'free', '']]) {
    await costs.getByRole('button', { name: 'Add' }).click();
    await panel(page).getByLabel('Name').fill(name);
    await panel(page).getByLabel('Billed').selectOption(billing);
    if (amount) await panel(page).getByLabel(/^Cost a/).fill(amount);
    await panel(page).getByRole('button', { name: 'Save cost' }).click();
    await expect(panel(page)).toHaveCount(0);
  }
  await expect(page.getByRole('link', { name: 'Running costs a month R180' })).toBeVisible();

  // The same service twice is refused, with the panel still open.
  await costs.getByRole('button', { name: 'Add' }).click();
  await panel(page).getByLabel('Name').fill('hosting');
  await panel(page).getByLabel(/^Cost a/).fill('1');
  await panel(page).getByRole('button', { name: 'Save cost' }).click();
  await expect(panel(page).getByRole('alert')).toContainText('already used');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Discard changes' }).click();

  await costs.getByRole('button', { name: /Hosting/ }).click();
  await panel(page).getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete cost' }).click();
  await expect(page.getByRole('link', { name: 'Running costs a month R10' })).toBeVisible();
  expect((await api.from('running_costs').select('name, amount').order('name')).data).toEqual([{ name: 'Domain', amount: 120 }, { name: 'Email', amount: 0 }]);
});

test('money stays with the owner and administrators', async ({ page }) => {
  const owner = await newUser('Boss');
  const { api, id, user_id } = await business(owner);
  const { error } = await api.from('payments').insert({ workspace_id: id, user_id, amount: 900 });
  if (error) throw error;
  const member = await newUser('Helper');
  await (await apiAs(member)).rpc('ensure_my_account');
  await api.rpc('add_workspace_member', { p_workspace: id, p_email: member, p_role: 'member' });
  await signIn(page, member);
  await page.goto('/w/lumina-cube/projects');
  await expect(page.getByRole('link', { name: /Garden Shop/ })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Money' })).toHaveCount(0);
  await page.goto('/w/lumina-cube/money');
  await expect(page.getByText('There is no money page for you')).toBeVisible();
});

test('the app still works on a database without payments', async ({ page }) => {
  const email = await newUser('Older');
  await business(email);
  // What a hosted database answers before the migration is applied.
  for (const table of ['payments', 'running_costs']) {
    await page.route(`**/rest/v1/${table}*`, (route) =>
      route.fulfill({ status: 404, json: { code: 'PGRST205', message: `Could not find the table 'public.${table}' in the schema cache` } })
    );
  }
  await signIn(page, email);
  await page.goto('/w/lumina-cube/projects');
  await expect(page.getByRole('link', { name: 'Money' })).toHaveCount(0);
  await page.getByRole('link', { name: /Garden Shop/ }).click();
  await expect(page.getByLabel('Quoted (R)')).toHaveValue('6500');
  await expect(page.getByRole('button', { name: 'Record a payment' })).toHaveCount(0);
});
