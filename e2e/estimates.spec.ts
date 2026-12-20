import { expect, test } from '@playwright/test';
import { addWorkspace, day, expectRow, newUser, signIn } from './helpers';

test('the time a task needs is set, added up per day, and cleared', async ({ page }) => {
  page.on('pageerror', (error) => { throw error; });
  const email = await newUser('Estimator');
  const { api, id } = await addWorkspace(email);
  const user_id = (await api.auth.getUser()).data.user!.id;
  const { error } = await api.from('tasks').insert([
    // An unusual length, set outside the app, is kept.
    { id: crypto.randomUUID(), user_id, workspace_id: id, title: 'Write quote', due_date: day(), estimate_minutes: 100, created_at: new Date().toISOString() },
    { id: crypto.randomUUID(), user_id, workspace_id: id, title: 'Call client', due_date: day(), estimate_minutes: null, created_at: new Date().toISOString() },
  ]);
  if (error) throw error;
  await signIn(page, email);
  await expect(page.getByText('About 1h 40m of work left, 1 without an estimate')).toBeVisible();

  await page.getByRole('button', { name: 'New task' }).first().click();
  await page.getByLabel('Task title').fill('Build page');
  await page.getByRole('dialog').getByRole('button', { name: 'Tomorrow' }).click();
  await page.getByLabel('Time needed').selectOption('2h');
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const tomorrow = page.getByRole('group', { name: 'Next seven days' }).getByRole('button').nth(1);
  await expect(tomorrow).toHaveAccessibleName(/1 task, about 2h$/);

  await page.goto('/tasks');
  const today = page.locator('section', { has: page.getByRole('heading', { name: /^Today/ }) });
  await expect(today.getByRole('heading')).toContainText('about 1h 40m+');
  await page.getByText('Write quote', { exact: true }).click();
  await expect(page.getByLabel('Time needed')).toHaveValue('100');
  await page.getByLabel('Time needed').selectOption('Not set');
  await expectRow(email, 'Write quote', { estimate_minutes: null });
  await page.keyboard.press('Escape');
  await expect(today.getByRole('heading')).not.toContainText('about');
});
