import { expect, test, type Page } from '@playwright/test';
import { addWorkspace, day, expectRow, newUser, signIn } from './helpers';

/** A Monday in the middle of a month. */
const MONDAY = new Date('2026-07-13T08:00:00+02:00');

async function start(page: Page, name: string) {
  page.on('pageerror', (error) => { throw error; });
  const email = await newUser(name);
  const { api, id } = await addWorkspace(email);
  return { email, api, id, user_id: (await api.auth.getUser()).data.user!.id };
}
type Api = Awaited<ReturnType<typeof start>>['api'];
const ticks = (api: Api) => async () => (await api.from('routine_checks').select('done_on').order('done_on')).data!.map((c) => c.done_on);

test('a routine is added, ticked on My Day, corrected, paused and deleted', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY);
  const { email, api } = await start(page, 'Runner');
  await signIn(page, email);
  // Nothing is shown until there is something to tick.
  await expect(page.getByRole('region', { name: 'Routines' })).toHaveCount(0);

  await page.getByRole('link', { name: 'Goals and routines' }).first().click();
  await page.getByRole('button', { name: 'New routine' }).click();
  const panel = page.getByRole('dialog');
  await panel.getByLabel('What').fill('Training');
  await panel.getByLabel('How often').selectOption('A number of times a week');
  await panel.getByRole('button', { name: '4', exact: true }).click();
  await panel.getByRole('button', { name: 'Save routine' }).click();
  await expect(panel).toHaveCount(0);
  await page.getByRole('button', { name: 'New routine' }).click();
  await panel.getByLabel('What').fill('Stretch');
  await panel.getByLabel('Time of day').selectOption('Evening');
  await panel.getByLabel('How often').selectOption('On chosen days');
  // Not today, so it stays off My Day.
  await panel.getByRole('button', { name: 'Monday' }).click();
  await panel.getByRole('button', { name: 'Save routine' }).click();
  await expect(page.getByText('Tue, Wed, Thu, Fri, Sat, Sun, evening')).toBeVisible();

  await page.getByRole('link', { name: 'My Day' }).first().click();
  const bar = page.getByRole('region', { name: 'Routines' });
  await expect(bar.getByRole('button')).toHaveCount(1);
  const chip = bar.getByRole('button', { name: /Training/ });
  await expect(chip).toContainText('0 of 4 this week');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'true');
  await expect(chip).toContainText('1 of 4 this week');
  await expect.poll(ticks(api)).toEqual(['2026-07-13']);
  // Already unticked on another device: no error, and both agree.
  await api.from('routine_checks').delete().eq('done_on', '2026-07-13');
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  await chip.click();
  await chip.click();
  await chip.click();
  await expect.poll(ticks(api)).toEqual(['2026-07-13']);
  // Business work only: routines step aside.
  await page.getByRole('group', { name: 'Show workspaces' }).getByRole('button', { name: 'Lumina Cube' }).click();
  await expect(bar).toHaveCount(0);

  // A forgotten day can be ticked later; a day to come cannot.
  await page.goto('/goals');
  const weeks = page.getByRole('group', { name: 'Training, the last four weeks' });
  await weeks.getByRole('button', { name: 'Friday, 10 July' }).click();
  await expect.poll(ticks(api)).toEqual(['2026-07-10', '2026-07-13']);
  await expect(weeks.getByRole('button', { name: 'Tuesday, 14 July' })).toBeDisabled();

  await page.getByRole('button', { name: 'Edit Training' }).click();
  await panel.getByRole('checkbox').check();
  await panel.getByRole('button', { name: 'Save routine' }).click();
  await expect(weeks).toHaveCount(0);
  expect(await ticks(api)()).toHaveLength(2);
  await page.getByRole('button', { name: /^Training/ }).click();
  await panel.getByRole('button', { name: 'Delete' }).click();
  await panel.getByRole('button', { name: 'Delete routine' }).click();
  await expect.poll(ticks(api)).toEqual([]);
});

test('a tick that cannot be saved is taken back and reported', async ({ page }) => {
  const { email, api, user_id } = await start(page, 'Offline');
  const { error } = await api.from('routines').insert({ user_id, name: 'Walk' });
  if (error) throw error;
  await signIn(page, email);
  await page.route('**/rest/v1/routine_checks*', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()));
  const chip = page.getByRole('region', { name: 'Routines' }).getByRole('button', { name: 'Walk' });
  await chip.click();
  await expect(chip).toHaveAttribute('aria-pressed', 'false');
  expect(await ticks(api)()).toEqual([]);
});

test('goals are measured, planned, limited and finished', async ({ page }) => {
  await page.clock.setFixedTime(MONDAY);
  const { email, api, id, user_id } = await start(page, 'Dreamer');
  await signIn(page, email);
  await page.goto('/goals');
  const panel = page.getByRole('dialog');
  await page.getByRole('button', { name: 'New goal' }).click();
  await panel.getByLabel('Goal', { exact: true }).fill('Read more');
  await panel.getByLabel('By when').fill('2026-12-31');
  await panel.getByLabel('Measure it by').selectOption('A number, such as books');
  await panel.getByLabel('What you count').fill('books');
  await panel.getByLabel('So far').fill('1');
  await panel.getByLabel('Target').fill('3');
  await panel.getByRole('button', { name: 'Save goal' }).click();
  await expect(page.getByText('1 of 3 books')).toBeVisible();
  await expect(page.getByText('By 31 December 2026')).toBeVisible();

  // Nothing planned: My Day says so on a Monday, and stops once there is a step.
  await page.getByRole('link', { name: 'My Day' }).first().click();
  await page.getByRole('link', { name: 'Plan one step' }).click();
  await page.getByPlaceholder('Add a next step').fill('Choose a book');
  await page.keyboard.press('Enter');
  const goal = (await api.from('goals').select('*')).data![0];
  expect(goal).toMatchObject({ title: 'Read more', status: 'active', current_value: 1, target_value: 3, metric_label: 'books' });
  await expectRow(email, 'Choose a book', { goal_id: goal.id, workspace_id: goal.workspace_id });
  await page.getByRole('link', { name: 'My Day' }).first().click();
  await expect(page.getByRole('link', { name: 'Plan one step' })).toHaveCount(0);

  await page.goto('/goals');
  const count = page.getByRole('button', { name: 'One more for Read more' });
  await count.click();
  await expect(page.getByText('2 of 3 books')).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('1 of 3 books')).toBeVisible();
  await count.click();
  await expect(page.getByText('2 of 3 books')).toBeVisible();
  await count.click();
  await page.getByRole('button', { name: 'Mark as done' }).click();
  await expect(page.getByRole('heading', { name: /^Finished/ })).toBeVisible();
  await expect.poll(async () => (await api.from('goals').select('status, completed_at')).data).toEqual([{ status: 'done', completed_at: expect.any(String) }]);

  // A fourth active goal in one workspace starts under Later.
  const made = await api.from('goals').insert([1, 2, 3].map((n) => ({ id: crypto.randomUUID(), user_id, workspace_id: id, title: `Goal ${n}`, created_at: new Date().toISOString() })));
  if (made.error) throw made.error;
  await page.reload();
  await page.getByRole('button', { name: 'New goal' }).click();
  await panel.getByLabel('Goal', { exact: true }).fill('Save for a desk');
  await panel.getByLabel('Workspace').selectOption({ label: 'Lumina Cube' });
  await expect(panel.getByLabel('Status')).toHaveValue('paused');
  await panel.getByLabel('Measure it by').selectOption('Money saved');
  await panel.getByLabel('Target').fill('R2 000');
  await panel.getByRole('button', { name: 'Save goal' }).click();
  await page.getByRole('button', { name: /Save for a desk/ }).click();
  await expect(panel.getByLabel('Target')).toHaveValue('2000');
  await panel.getByRole('button', { name: 'Delete' }).click();
  await panel.getByRole('button', { name: 'Delete goal' }).click();
  await expect.poll(async () => (await api.from('goals').select('id').eq('title', 'Save for a desk')).data).toEqual([]);
});

test('the app still works on a database without the routine tables', async ({ page }) => {
  const { email, api, id, user_id } = await start(page, 'Early');
  await api.from('tasks').insert({ id: crypto.randomUUID(), user_id, workspace_id: id, title: 'Still here', due_date: day(), created_at: new Date().toISOString() });
  await page.route('**/rest/v1/routine*', (route) => route.fulfill({ status: 404, json: { code: 'PGRST205', message: 'Could not find the table' } }));
  await signIn(page, email);
  await expect(page.getByText('Still here', { exact: true }).first()).toBeVisible();
  await page.goto('/goals');
  await expect(page.getByText('No routines yet.')).toBeVisible();
});
