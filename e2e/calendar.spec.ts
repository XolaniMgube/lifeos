import { expect, test, type Page } from '@playwright/test';
import { addWorkspace, day, expectRow, newUser, signIn } from './helpers';

const cell = (page: Page, date: string) => page.locator(`[data-date="${date}"]`);
const agenda = (page: Page) => page.getByRole('list', { name: 'Meetings and blocked time' });

/** Noon on the 10th of a 31-day month, so nearby days are always on the same page. */
const NOW = new Date(`${day().slice(0, 4)}-07-10T12:00:00+02:00`);
const date = (d: number) => `${NOW.getFullYear()}-07-${String(d).padStart(2, '0')}`;

async function setup(page: Page) {
  page.on('pageerror', (error) => { throw error; });
  const email = await newUser('Planner');
  const { api, id } = await addWorkspace(email);
  const user_id = (await api.auth.getUser()).data.user!.id;
  const task = (title: string, due_date: string | null, estimate_minutes: number | null = null) => ({
    id: crypto.randomUUID(), user_id, workspace_id: id, title, due_date, estimate_minutes, created_at: new Date().toISOString(),
  });
  return { email, api, id, user_id, task };
}
type Api = Awaited<ReturnType<typeof setup>>['api'];
const events = (api: Api) => async () => (await api.from('events').select('*').order('starts_at')).data!.map((e) => `${e.kind} ${e.title} ${e.event_date} ${e.starts_at.slice(0, 5)}-${e.ends_at.slice(0, 5)}`);

test('a meeting is planned, warned about, changed and deleted', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const { email, api } = await setup(page);
  await signIn(page, email);
  await page.getByRole('link', { name: 'Calendar' }).first().click();
  await expect(page.getByRole('heading', { name: 'July', level: 2 })).toBeVisible();

  await cell(page, date(15)).getByRole('button').first().click({ position: { x: 10, y: 10 } });
  await page.getByRole('button', { name: 'Add time' }).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByLabel('Date')).toHaveValue(date(15));
  await expect(panel.getByLabel('Starts')).toHaveValue('09:00');
  await panel.getByLabel('Meeting about').fill('Site visit');
  await panel.getByLabel('Workspace').selectOption({ label: 'Lumina Cube' });
  await panel.getByLabel('Starts').fill('14:00');
  // The length is kept when the start moves.
  await expect(panel.getByLabel('Ends')).toHaveValue('15:00');
  await panel.getByRole('button', { name: '2h', exact: true }).click();
  await expect(panel.getByLabel('Ends')).toHaveValue('16:00');
  await panel.getByLabel('Where, or a link').fill('https://meet.example.test/abc');
  await panel.getByRole('button', { name: 'Save meeting' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(events(api)).toEqual([`meeting Site visit ${date(15)} 14:00-16:00`]);
  await expect(agenda(page).getByRole('link', { name: 'Join Site visit' })).toHaveAttribute('href', 'https://meet.example.test/abc');

  // A second one at the same time is allowed, with a warning. A backwards one is not.
  await page.getByRole('button', { name: 'Add time' }).click();
  await panel.getByRole('button', { name: 'Focus time' }).click();
  await panel.getByLabel('What you will work on').fill('Deep work');
  await panel.getByLabel('Starts').fill('15:30');
  await expect(panel.getByRole('status').filter({ hasText: 'At the same time as Site visit (14:00–16:00)' })).toBeVisible();
  await panel.getByLabel('Ends').fill('15:00');
  await expect(panel.getByText('It has to end after it starts')).toBeVisible();
  await panel.getByRole('button', { name: 'Save time block' }).click();
  await expect(panel).toBeVisible();
  expect(await events(api)()).toHaveLength(1);
  await panel.getByLabel('Ends').fill('17:00');
  await panel.getByRole('button', { name: 'Save time block' }).click();
  await expect(agenda(page).getByRole('listitem')).toHaveCount(2);

  // It is still there after a reload, and can be changed and removed.
  await page.reload();
  await cell(page, date(15)).getByRole('button').first().click({ position: { x: 10, y: 10 } });
  await agenda(page).getByRole('button', { name: /Site visit/ }).click();
  await panel.getByLabel('Date').fill(date(16));
  await panel.getByRole('button', { name: 'Save meeting' }).click();
  await expect(cell(page, date(16)).getByRole('button', { name: '14:00 Site visit' })).toBeVisible();
  await cell(page, date(16)).getByRole('button', { name: '14:00 Site visit' }).click();
  await panel.getByRole('button', { name: 'Delete' }).click();
  await panel.getByRole('button', { name: 'Delete meeting' }).click();
  await expect.poll(events(api)).toEqual([`focus Deep work ${date(15)} 15:30-17:00`]);
});

test('time is blocked from a task, and shown on My Day', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const { email, api, task } = await setup(page);
  const { error } = await api.from('tasks').insert([task('Build quote page', date(10), 120)]);
  if (error) throw error;
  await signIn(page, email);
  await page.goto('/tasks');
  await page.getByText('Build quote page', { exact: true }).click();
  await page.getByRole('button', { name: 'Block time for this' }).click();
  const panel = page.getByRole('dialog');
  await expect(panel.getByLabel('What you will work on')).toHaveValue('Build quote page');
  await expect(panel.getByLabel('Ends')).toHaveValue('14:00');
  await panel.getByRole('button', { name: 'Save time block' }).click();
  await expect.poll(events(api)).toEqual([`focus Build quote page ${date(10)} 12:00-14:00`]);

  // The task lists its block, and the hours are counted once.
  await page.getByText('Build quote page', { exact: true }).click();
  await expect(page.getByRole('button', { name: /12:00–14:00/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('link', { name: 'My Day' }).first().click();
  await expect(agenda(page)).toContainText('Now');
  await expect(page.getByRole('group', { name: 'Next seven days' }).getByRole('button').first()).toHaveAccessibleName(/1 task, 1 in the calendar, about 2h$/);

  // The block outlives its task.
  await api.from('tasks').delete().eq('title', 'Build quote page');
  expect((await api.from('events').select('task_id')).data).toEqual([{ task_id: null }]);
});

test('tasks and events are dragged to another day, and months are browsed', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  const { email, api, id, user_id, task } = await setup(page);
  const added = await api.from('tasks').insert([task('Call client', null), task('Send invoice', date(10))]);
  const booked = await api.from('events').insert({ user_id, workspace_id: id, kind: 'meeting', title: 'Review', event_date: date(10), starts_at: '09:00', ends_at: '10:00' });
  if (added.error || booked.error) throw added.error ?? booked.error;
  await signIn(page, email);
  await page.goto('/calendar');

  await page.getByText('Call client', { exact: true }).dragTo(cell(page, date(21)));
  await expectRow(email, 'Call client', { due_date: date(21) });
  await cell(page, date(10)).getByRole('button', { name: 'Send invoice' }).dragTo(cell(page, date(22)));
  await expectRow(email, 'Send invoice', { due_date: date(22) });
  await cell(page, date(10)).getByRole('button', { name: '09:00 Review' }).dragTo(cell(page, date(23)));
  await expect.poll(events(api)).toEqual([`meeting Review ${date(23)} 09:00-10:00`]);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(events(api)).toEqual([`meeting Review ${date(10)} 09:00-10:00`]);

  await page.getByRole('button', { name: 'Next month' }).click();
  await expect(page.getByRole('heading', { name: /^August/ })).toBeVisible();
  await page.getByPlaceholder(/Add a task for/).fill('Plan ahead');
  await page.keyboard.press('Enter');
  await expectRow(email, 'Plan ahead', { due_date: `${NOW.getFullYear()}-08-01` });
  await page.getByRole('button', { name: 'Today', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'July', level: 2 })).toBeVisible();

  // One workspace at a time.
  await page.getByRole('group', { name: 'Show workspaces' }).getByRole('button', { name: 'Personal' }).click();
  await expect(cell(page, date(21)).getByRole('button', { name: 'Call client' })).toHaveCount(0);
});
