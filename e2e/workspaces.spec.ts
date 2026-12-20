import { expect, test, type Page } from '@playwright/test';
import { addWorkspace, apiAs, day, expectRow, newUser, signIn } from './helpers';

/** Fails a test on any uncaught page error. */
test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

async function quickAdd(page: Page, title: string, workspace: string, due: 'Today' | 'Tomorrow' = 'Today') {
  await page.keyboard.press('Alt+n');
  const dialog = page.getByRole('dialog', { name: 'New task' });
  await dialog.getByLabel('Task title').fill(title);
  await dialog.getByLabel('Workspace').selectOption({ label: workspace });
  await dialog.getByRole('button', { name: due }).click();
  await dialog.getByRole('button', { name: 'Add task' }).click();
  await expect(dialog).toBeHidden();
}

test('signed-out visitors are sent to the login page', async ({ page }) => {
  for (const path of ['/', '/tasks', '/w/personal', '/settings']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login$/);
  }
});

test('a new account gets a private workspace and can create a business one', async ({ page }) => {
  await signIn(page, await newUser('Thandi'));
  await page.getByRole('button', { name: 'New workspace' }).click();
  await page.getByLabel('Name').fill('Lumina Cube');
  await page.getByRole('button', { name: 'Create workspace' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Lumina Cube' })).toBeVisible();

  await page.getByRole('link', { name: 'Departments' }).click();
  await expect(page.getByText('Sales and Business Development')).toBeVisible();
  await page.goto('/w/personal/settings');
  await expect(page.getByText('Private to you')).toBeVisible();
  await expect(page.getByLabel('Add someone by email')).toHaveCount(0);
});

test('My Day combines workspaces without duplicating; each task stays in its own', async ({ page }) => {
  const email = await newUser('Sipho');
  await addWorkspace(email);
  await signIn(page, email);
  await quickAdd(page, 'Book dentist', 'Personal');
  await quickAdd(page, 'Send proposal', 'Lumina Cube');

  for (const [title, workspace] of [['Book dentist', 'Personal'], ['Send proposal', 'Lumina Cube']]) {
    await expect(page.getByRole('main').getByText(title, { exact: true })).toHaveCount(1);
    const card = page.getByRole('region', { name: 'Start here' }).or(page.getByRole('listitem')).filter({ hasText: title });
    await expect(card).toContainText(workspace);
  }
  await page.getByRole('group', { name: 'Show workspaces' }).getByRole('button', { name: 'Lumina Cube' }).click();
  await expect(page.getByText('Book dentist')).toHaveCount(0);

  await page.goto('/w/personal/tasks');
  await expect(page.getByText('Book dentist')).toBeVisible();
  await expect(page.getByText('Send proposal')).toHaveCount(0);
  await page.goto('/w/lumina-cube/tasks');
  await expect(page.getByText('Send proposal')).toBeVisible();
  await expect(page.getByText('Book dentist')).toHaveCount(0);
});

test('edits in the task panel persist, and completing moves a task to done', async ({ page }) => {
  const email = await newUser('Lerato');
  await addWorkspace(email);
  await signIn(page, email);
  await quickAdd(page, 'Draft brief', 'Lumina Cube');
  await page.getByRole('button', { name: 'Open task' }).click();

  const panel = page.getByRole('dialog');
  await expect.poll(async () => (await panel.boundingBox())!.x).toBeGreaterThan(600); // docked right
  await panel.getByLabel('Notes').fill('Include pricing');
  await panel.getByLabel('Department').selectOption({ label: 'Marketing and SEO' });
  await panel.getByLabel('Priority').selectOption('high');
  await panel.getByLabel('Due date').fill(day(3));
  await expectRow(email, 'Draft brief', { notes: 'Include pricing', priority: 'high', due_date: day(3), status: 'open' });

  await page.reload();
  await page.goto('/w/lumina-cube/tasks');
  const row = page.getByRole('listitem').filter({ hasText: 'Draft brief' });
  await expect(row).toContainText('Marketing and SEO');
  await row.getByRole('button', { name: 'Complete Draft brief' }).click();
  await expectRow(email, 'Draft brief', { status: 'done', completed_at: expect.any(String) });
  await page.getByRole('button', { name: /^Completed/ }).click();
  await page.getByRole('button', { name: 'Reopen Draft brief' }).click();
  await expectRow(email, 'Draft brief', { status: 'open', completed_at: null });
});

test('moving a task to another workspace clears links that belong to the old one', async ({ page }) => {
  const email = await newUser('Naledi');
  const { api } = await addWorkspace(email);
  const { data: personal } = await api.from('workspaces').select('id').eq('is_default', true).single();
  await signIn(page, email);
  await quickAdd(page, 'Misfiled', 'Lumina Cube');
  await page.getByRole('button', { name: 'Open task' }).click();
  const panel = page.getByRole('dialog');
  await panel.getByLabel('Department').selectOption({ label: 'Finance' });
  await panel.getByLabel('Workspace').selectOption({ label: 'Personal' });
  await panel.getByRole('button', { name: 'Move task' }).click();
  await expect(panel.getByLabel('Life area')).toHaveValue('');
  await expectRow(email, 'Misfiled', { workspace_id: personal!.id, area_id: null });
});

test('a business member sees the business and nothing personal, in the app or through the API', async ({ page }) => {
  const owner = await newUser('Owner');
  const member = await newUser('Member');
  const { api, id } = await addWorkspace(owner, 'Shared Co');
  const { data: personal } = await api.from('workspaces').select('id').eq('is_default', true).single();
  const uid = (await api.auth.getUser()).data.user!.id;
  const base = { user_id: uid, created_at: new Date().toISOString(), due_date: day() };
  const ids = { secret: `secret-${id}`, shared: `shared-${id}` };
  expect((await api.from('tasks').insert([
    { ...base, id: ids.secret, title: 'Private medical', workspace_id: personal!.id },
    { ...base, id: ids.shared, title: 'Client kickoff', workspace_id: id },
  ])).error).toBeNull();

  // The owner adds the member through the interface.
  await signIn(page, owner);
  await page.goto('/w/shared-co/settings');
  await page.getByLabel('Add someone by email').fill(member);
  await page.getByRole('button', { name: 'Add member' }).click();
  await expect(page.getByLabel('Role for Member')).toHaveValue('member');
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(page, member);
  // Not assigned to them, so it is not part of their day.
  await expect(page.getByText('Client kickoff')).toHaveCount(0);
  await page.goto('/w/shared-co/tasks');
  await expect(page.getByText('Client kickoff')).toBeVisible();
  await page.goto(`/w/${personal!.id}`);
  await expect(page.getByText('you do not have access to it')).toBeVisible();
  await page.keyboard.press('Control+k');
  await page.getByRole('combobox').fill('medical');
  await expect(page.getByRole('option')).toHaveCount(2); // only “New task” and “New meeting”

  const attacker = await apiAs(member);
  expect((await attacker.from('tasks').select('*').eq('id', ids.secret)).data).toEqual([]);
  expect((await attacker.from('tasks').select('*').eq('workspace_id', personal!.id)).data).toEqual([]);
  expect((await attacker.from('tasks').update({ title: 'x' }).eq('id', ids.secret).select()).data).toEqual([]);
  expect((await attacker.from('tasks').delete().eq('id', ids.shared).select()).data).toEqual([]);
});

test('tasks can be dragged to a day, rescheduled in one click, and both undone', async ({ page }) => {
  const email = await newUser('Planner');
  await signIn(page, email);
  await quickAdd(page, 'Focus', 'Personal');
  await quickAdd(page, 'Movable', 'Personal');
  const days = page.getByRole('group', { name: 'Next seven days' }).getByRole('button');
  const row = page.getByRole('listitem').filter({ hasText: 'Movable' });

  await row.dragTo(days.nth(3));
  await expectRow(email, 'Movable', { due_date: day(3) });
  await expect(days.nth(3)).toHaveAccessibleName(/, 1 task$/);
  await days.nth(3).click();
  await expect(row).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expectRow(email, 'Movable', { due_date: day() });

  await days.first().click();
  await row.getByRole('button', { name: 'Move Movable to tomorrow' }).click();
  await expectRow(email, 'Movable', { due_date: day(1) });

  await page.getByRole('button', { name: 'Complete Focus' }).click();
  await expectRow(email, 'Focus', { status: 'done' });
  await page.getByRole('button', { name: 'Undo' }).click();
  await expectRow(email, 'Focus', { status: 'open', completed_at: null });
});

test('the sidebar shows every workspace, opens its pages, and tracks the day', async ({ page }) => {
  const email = await newUser('Sidebar');
  await addWorkspace(email);
  await signIn(page, email);
  const sidebar = page.getByRole('complementary').first();
  await expect(sidebar.getByRole('link', { name: 'Departments' })).toBeHidden();
  await sidebar.getByRole('button', { name: 'Lumina Cube pages' }).click();
  await sidebar.getByRole('link', { name: 'Departments' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Departments' })).toBeVisible();

  await page.getByRole('button', { name: 'Collapse sidebar' }).click();
  await sidebar.getByRole('link', { name: 'Tasks', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Tasks' })).toBeVisible();
  await page.getByRole('button', { name: 'Expand sidebar' }).click();

  await quickAdd(page, 'Count me', 'Lumina Cube');
  await expect(sidebar).toContainText('0 of 1 done');
  await page.getByRole('link', { name: 'My Day', exact: true }).click();
  await page.getByRole('button', { name: 'Complete Count me' }).click();
  await expect(sidebar).toContainText('1 of 1 done');
});

test('a failed save is reported, kept, and can be retried', async ({ page }) => {
  const email = await newUser('Offline');
  await signIn(page, email);
  await quickAdd(page, 'Flaky', 'Personal');
  await page.getByRole('button', { name: 'Open task' }).click();
  await page.route('**/rest/v1/tasks*', (route) => route.abort());
  await page.getByLabel('Notes').fill('typed while offline');
  const alert = page.getByRole('dialog').getByRole('alert');
  await expect(alert).toContainText('Could not reach the server');
  await page.unroute('**/rest/v1/tasks*');
  await alert.getByRole('button', { name: 'Retry' }).click();
  await expectRow(email, 'Flaky', { notes: 'typed while offline' });
});

test('areas can be added, reordered, archived and restored', async ({ page }) => {
  await signIn(page, await newUser('Areas'));
  await page.goto('/w/personal/areas');
  await page.getByLabel('New life area').fill('Music');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Music' })).toBeVisible();
  await page.getByRole('button', { name: 'Move Music up' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  await page.reload();
  const names = page.getByRole('main').getByRole('listitem');
  await expect(names.nth(11)).toContainText('Music');
  await page.getByRole('button', { name: 'Edit Music' }).click();
  await page.getByRole('button', { name: 'Archive' }).click();
  await page.getByRole('button', { name: 'Restore' }).click();
  await expect(page.getByRole('button', { name: 'Edit Music' })).toBeVisible();
});

test('phone layout: no sideways scrolling, and tasks can be captured from the bottom bar', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const email = await newUser('Mobile');
  const { api, id } = await addWorkspace(email);
  await api.from('workspaces').update({ has_clients: true }).eq('id', id);
  await signIn(page, email);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('button', { name: 'New task' }).click();
  const sheet = await page.getByRole('dialog').boundingBox();
  expect(sheet!.x).toBeGreaterThan(0);
  expect(sheet!.x + sheet!.width).toBeLessThan(360);
  await page.getByLabel('Task title').fill('A long task title that has to wrap or truncate without pushing the layout sideways');
  await page.getByRole('dialog').getByRole('button', { name: 'Today' }).click();
  await page.getByRole('button', { name: 'Add task' }).click();
  await expect(page.getByRole('region', { name: 'Start here' })).toBeVisible();
  for (const path of ['/', '/tasks', '/calendar', '/goals', '/settings', '/w/lumina-cube', '/w/lumina-cube/tasks', '/w/lumina-cube/areas', '/w/lumina-cube/projects', '/w/lumina-cube/clients', '/w/lumina-cube/leads', '/w/lumina-cube/money', '/w/lumina-cube/documents', '/w/lumina-cube/settings']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await page.getByRole('dialog').getByRole('link', { name: /^Personal/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Personal' })).toBeVisible();
});

test('light is the default theme, and choosing dark survives a reload', async ({ page }) => {
  // A value saved before the soft light theme existed.
  await page.addInitScript(() => {
    if (!localStorage.getItem('lifeos-theme')) localStorage.setItem('lifeos-theme', '{"state":{"theme":"dark"},"version":0}');
  });
  await signIn(page, await newUser('Theme'));
  const html = page.locator('html');
  await expect(html).not.toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('button', { name: 'Use dark theme' }).click();
  await page.reload();
  await expect(html).toHaveClass(/dark/);
  await page.getByRole('button', { name: 'Account menu' }).click();
  await expect(page.getByRole('button', { name: 'Use light theme' })).toBeVisible();
});
