import { expect, test, type Page } from '@playwright/test';
import { addWorkspace, apiAs, newUser, signIn } from './helpers';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

async function withDocument(email: string) {
  const { api, id } = await addWorkspace(email);
  const user_id = (await api.auth.getUser()).data.user!.id;
  const { error } = await api.from('documents').insert({ workspace_id: id, user_id, name: 'Prices', category: 'Sales', body: '## Starter\n\n| Item | Price |\n| --- | --- |\n| Extra page | R500 |\n\n- **Includes** hosting' });
  if (error) throw error;
  return { api, id };
}

const sidebar = (page: Page) => page.getByRole('complementary').first();

test('a document is written, previewed, saved and found again', async ({ page }) => {
  const email = await newUser('Writer');
  const { api } = await addWorkspace(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube');
  await sidebar(page).getByRole('link', { name: 'Documents' }).click();
  await page.getByPlaceholder('Add a document').fill('Launch checklist');
  await page.keyboard.press('Enter');

  // A new document opens ready to write in.
  await page.getByLabel('Text').fill('## Before launch\n\n1. Test **payments**\n2. Back up\n\n- [x] Domain');
  await page.getByLabel('Category').fill('Delivery');
  await page.getByRole('button', { name: 'Preview' }).click();
  await expect(page.getByRole('heading', { name: 'Before launch', level: 2 })).toBeVisible();

  // Looking something up elsewhere keeps the draft, and nothing is saved yet.
  await sidebar(page).getByRole('link', { name: 'Documents' }).click();
  await expect(page.getByText('Unsaved changes')).toBeVisible();
  expect((await api.from('documents').select('name, body')).data).toEqual([{ name: 'Launch checklist', body: '' }]);
  await page.getByRole('link', { name: /Launch checklist/ }).click();
  await page.getByRole('button', { name: 'Save document' }).click();
  await expect(page.getByRole('button', { name: 'Edit' })).toBeVisible();
  await expect(page.getByRole('article').locator('ol > li')).toHaveText(['Test payments', 'Back up']);
  await expect(page.getByRole('article').getByRole('checkbox', { name: 'Done' })).toBeChecked();

  // A second edit works without a reload. Cancelling a change asks first.
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Version').fill('v2');
  await page.getByRole('button', { name: 'Save document' }).click();
  await expect(page.getByText('Delivery · v2')).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Text').fill('oops');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Discard changes' }).click();
  await expect(page.getByRole('article')).toContainText('Test payments');

  // Search looks inside the text.
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('back up');
  await page.getByRole('option', { name: /Launch checklist/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Launch checklist');

  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByRole('button', { name: 'Delete document' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete document' }).click();
  await expect(page.getByText('No documents yet')).toBeVisible();
  expect((await api.from('documents').select('id')).data).toEqual([]);
});

test('a newer version elsewhere is never overwritten', async ({ page }) => {
  const email = await newUser('Twodevices');
  const { api } = await withDocument(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube/documents');
  await page.getByRole('link', { name: /Prices/ }).click();
  await page.getByRole('button', { name: 'Edit' }).click();
  await page.getByLabel('Text').fill('From the laptop');
  await api.from('documents').update({ body: 'From the phone' }).eq('name', 'Prices');
  await page.getByRole('button', { name: 'Save document' }).click();
  await expect(page.getByText('changed or deleted somewhere else')).toBeVisible();
  await expect(page.getByLabel('Text')).toHaveValue('From the laptop');
  expect((await api.from('documents').select('body')).data).toEqual([{ body: 'From the phone' }]);
});

test('a viewer reads; printing shows only the document', async ({ page }) => {
  const owner = await newUser('Boss');
  const { api, id } = await withDocument(owner);
  const viewer = await newUser('Reader');
  await (await apiAs(viewer)).rpc('ensure_my_account');
  await api.rpc('add_workspace_member', { p_workspace: id, p_email: viewer, p_role: 'viewer' });
  await signIn(page, viewer);
  await page.goto('/w/lumina-cube/documents');
  await expect(page.getByPlaceholder('Add a document')).toHaveCount(0);
  await page.getByRole('link', { name: /Prices/ }).click();
  await expect(page.getByRole('cell', { name: 'R500' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit' })).toHaveCount(0);
  await page.emulateMedia({ media: 'print' });
  await expect(page.getByRole('cell', { name: 'R500' })).toBeVisible();
  await expect(page.getByRole('banner')).toBeHidden();
  await expect(sidebar(page)).toBeHidden();
  await expect(page.getByRole('button', { name: 'Print or PDF' })).toBeHidden();
});

test('the app still works on a database without documents', async ({ page }) => {
  const email = await newUser('Older');
  await withDocument(email);
  // What a hosted database answers before the migration is applied.
  await page.route('**/rest/v1/documents*', (route) =>
    route.fulfill({ status: 404, json: { code: 'PGRST205', message: "Could not find the table 'public.documents' in the schema cache" } })
  );
  await signIn(page, email);
  await page.goto('/w/lumina-cube');
  await expect(page.getByRole('link', { name: 'Departments' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Documents' })).toHaveCount(0);
  await page.goto('/w/lumina-cube/documents');
  await expect(page.getByText('Documents are not set up in the database yet')).toBeVisible();
});
