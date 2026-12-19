import { expect, test } from '@playwright/test';
import { addWorkspace, expectRow, newUser, signIn } from './helpers';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

test('a client and project can be added, filled in, worked on and deleted', async ({ page }) => {
  const email = await newUser('Builder');
  const { api } = await addWorkspace(email);
  await signIn(page, email);

  // Clients stay out of the way until a workspace has them.
  await page.goto('/w/lumina-cube/settings');
  const sidebar = page.getByRole('complementary').first();
  await expect(sidebar.getByRole('link', { name: 'Projects' })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Clients' })).toHaveCount(0);
  await page.getByLabel('This workspace has clients').check();
  await sidebar.getByRole('link', { name: 'Clients' }).click();

  await page.getByLabel('Add a client').fill('Sunrise Shuttles');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Client name')).toHaveValue('Sunrise Shuttles');
  await page.getByLabel('Contact person').fill('Thabo');
  await page.getByLabel('Website').fill('sunrise.example');
  await page.getByLabel('Website').blur();
  await expect(page.getByRole('link', { name: 'Open website' })).toHaveAttribute('href', 'https://sunrise.example');

  await page.getByLabel('Add a project for this client').fill('Booking site');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Project name')).toHaveValue('Booking site');
  await page.getByLabel('Status').selectOption('waiting');
  await page.getByLabel('Payment').selectOption('partial');
  await page.getByLabel('Quoted (R)').fill('R7,000');
  await page.getByLabel('Quoted (R)').blur();
  await page.getByLabel('Live website').fill('not a site');
  await page.getByLabel('Live website').blur();
  await expect(page.getByText('Enter a web address')).toBeVisible();
  await page.getByLabel('Live website').fill('');
  await page.getByLabel('Live website').blur();
  await page.getByLabel('Next action').fill('Send the quote');
  await expect
    .poll(async () => (await api.from('projects').select('*, clients(*)')).data)
    .toEqual([
      expect.objectContaining({
        name: 'Booking site', status: 'waiting', payment_status: 'partial', quoted: 7000, live_url: null, next_action: 'Send the quote',
        clients: expect.objectContaining({ name: 'Sunrise Shuttles', contact_person: 'Thabo', website: 'https://sunrise.example' }),
      }),
    ]);

  // The next action becomes a task, which stays linked to the project.
  await page.getByRole('button', { name: 'Make it a task' }).click();
  await expect(page.getByRole('list', { name: 'Open tasks' })).toContainText('Send the quote');
  await expect(page.getByLabel('Next action')).toHaveValue('');
  const projectId = page.url().split('/').pop();
  await expectRow(email, 'Send the quote', { project_id: projectId });

  await sidebar.getByRole('link', { name: 'Projects' }).click();
  const row = page.getByRole('list', { name: 'Working on now' }).getByRole('listitem');
  await expect(row).toContainText('Waiting on client · Sunrise Shuttles');
  await expect(row).toContainText('Next: Send the quote');
  await expect(row).toContainText('Partly paid');
  await sidebar.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: 'Send the quote' })).toContainText('Booking site');

  // Search finds it, and deleting it keeps the task and the client.
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox', { name: 'Search everything' }).fill('booking');
  await page.getByRole('option', { name: /Booking site Project/ }).click();
  await page.getByRole('button', { name: 'Delete project' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete project' }).click();
  await expect(page.getByText('No projects yet.')).toBeVisible();
  await expectRow(email, 'Send the quote', { project_id: null });
  expect((await api.from('clients').select('name')).data).toEqual([{ name: 'Sunrise Shuttles' }]);
});
