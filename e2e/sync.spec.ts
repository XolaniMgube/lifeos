import { expect, test, type Page } from '@playwright/test';
import { addWorkspace, day, expectRow, newUser, signIn } from './helpers';

const comeBack = async (page: Page) => {
  await page.clock.fastForward(11_000);
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
};

async function setup(page: Page) {
  page.on('pageerror', (error) => { throw error; });
  await page.clock.install();
  const email = await newUser('Twice');
  const { api, id } = await addWorkspace(email);
  const user_id = (await api.auth.getUser()).data.user!.id;
  const task = (title: string) => ({ id: crypto.randomUUID(), user_id, workspace_id: id, title, due_date: day(), created_at: new Date().toISOString() });
  return { email, api, id, user_id, task };
}

test('changes from another device appear on coming back, and by themselves', async ({ page }) => {
  const { email, api, user_id, task } = await setup(page);
  await api.from('tasks').insert(task('First'));
  await signIn(page, email);
  await expect(page.getByText('First', { exact: true })).toBeVisible();

  await api.from('tasks').insert(task('From the phone'));
  await api.from('routines').insert({ user_id, name: 'Walk' });
  await comeBack(page);
  await expect(page.getByText('From the phone', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Walk' })).toBeVisible();

  await api.from('tasks').delete().eq('title', 'First');
  await page.clock.fastForward(2 * 60_000);
  await expect(page.getByText('First', { exact: true })).toHaveCount(0);

  // Without a connection, everything stays on screen.
  const offline = (url: URL) => url.pathname.startsWith('/rest/');
  await page.route(offline, (route) => route.abort());
  await comeBack(page);
  await page.waitForTimeout(500);
  await expect(page.getByText('From the phone', { exact: true })).toBeVisible();
  await page.unroute(offline);
});

test('a change made while fetching wins, and open work is left alone', async ({ page }) => {
  const { email, api, id, user_id, task } = await setup(page);
  await api.from('tasks').insert(task('Mine'));
  await api.from('documents').insert({ user_id, workspace_id: id, name: 'Notes', body: 'old' });
  await signIn(page, email);

  // Hold the answer, which still says the task is open, until it is completed here.
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  let fetched = 0;
  await page.route(/\/rest\/v1\/tasks\?select=\*/, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    fetched++;
    await held;
    await route.fulfill({ response });
  });
  await comeBack(page);
  await expect.poll(() => fetched).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Complete Mine' }).click();
  await page.clock.runFor(1000);
  await expectRow(email, 'Mine', { status: 'done' });
  release();
  await page.waitForTimeout(500);
  await expect(page.getByRole('button', { name: 'Complete Mine' })).toHaveCount(0);
  await page.unrouteAll({ behavior: 'wait' });

  // Nothing moves behind an open dialog.
  await page.getByRole('button', { name: 'New task' }).first().click();
  await page.getByLabel('Task title').fill('Half typed');
  await api.from('tasks').insert(task('Waits'));
  await comeBack(page);
  await page.waitForTimeout(500);
  await expect(page.getByLabel('Task title')).toHaveValue('Half typed');
  await expect(page.getByText('Waits', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  // It was put off, not forgotten.
  await page.clock.fastForward(6_000);
  await expect(page.getByText('Waits', { exact: true })).toBeVisible();

  // Text being written survives even if the document is deleted elsewhere.
  await page.goto('/w/lumina-cube/documents');
  await page.getByRole('link', { name: /Notes/ }).click();
  await page.getByRole('button', { name: 'Edit', exact: true }).click();
  const text = page.getByRole('textbox', { name: 'Text' });
  await text.fill('long new text');
  await api.from('documents').delete().eq('name', 'Notes');
  await comeBack(page);
  await page.waitForTimeout(500);
  await expect(text).toHaveValue('long new text');
});
