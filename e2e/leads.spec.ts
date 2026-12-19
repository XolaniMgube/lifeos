import { expect, test, type Page } from '@playwright/test';
import { addWorkspace, day, newUser, signIn } from './helpers';

test.beforeEach(({ page }) => {
  page.on('pageerror', (error) => { throw error; });
});

async function business(email: string) {
  const { api, id } = await addWorkspace(email);
  const user_id = (await api.auth.getUser()).data.user!.id;
  for (const { error } of [
    await api.from('workspaces').update({ has_clients: true, outreach_target: 2 }).eq('id', id),
    await api.from('leads').insert([
      { workspace_id: id, user_id, name: 'Corner Garage', email: 'garage@example.test', stage: 'new', priority: 'high', phone: '011 000 0000', pitch: 'No booking page', offer: 'Booking page' },
      { workspace_id: id, user_id, name: 'Garden Shop', email: 'garden@example.test', stage: 'new', priority: 'low' },
      { workspace_id: id, user_id, name: 'Late Bakery', email: 'bakery@example.test', stage: 'emailed', next_follow_up: day(-30) },
    ]),
  ]) if (error) throw error;
  return { api, id, user_id };
}

const card = (page: Page) => page.getByRole('region', { name: 'Emails today' });
const weekend = ['Sat', 'Sun'].includes(new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'Africa/Johannesburg' }).format(new Date()));

test('an email is recorded, counted against the target, undone and followed up', async ({ page }) => {
  const email = await newUser('Sender');
  const { api } = await business(email);
  await signIn(page, email);
  await expect(card(page)).toContainText('1 follow-up due');
  await card(page).getByRole('link', { name: 'Leads' }).click();

  await expect(page.getByRole('list', { name: 'Follow up now' })).toContainText('Late Bakery');
  await expect(page.getByRole('list', { name: 'To email' }).getByRole('listitem')).toHaveText([/Corner Garage/, /Garden Shop/]);
  await page.getByRole('link', { name: /Corner Garage/ }).click();
  await expect(page.getByLabel('Pitch')).toHaveValue('No booking page');
  const lead = async () => (await api.from('leads').select('stage, next_follow_up').eq('name', 'Corner Garage').single()).data;
  const sent = async () => (await api.from('outreach').select('business, kind, subject, sent_on').order('sent_on')).data;
  await page.getByRole('button', { name: 'Mark as sent' }).click();
  await expect(page.getByRole('list', { name: 'Emails sent' }).getByRole('listitem')).toHaveCount(1);
  await expect.poll(async () => (await lead())?.stage).toBe('emailed');
  expect((await lead())!.next_follow_up > day(6)).toBe(true);
  await expect(page.getByRole('button', { name: 'Mark as sent' })).toBeDisabled();

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('list', { name: 'Emails sent' })).toHaveCount(0);
  await expect.poll(lead).toEqual({ stage: 'new', next_follow_up: null });
  expect(await sent()).toEqual([]);

  // Sent yesterday but only logged now, then followed up today.
  await page.getByLabel('Sent on').fill(day(-1));
  await page.getByRole('button', { name: 'Mark as sent' }).click();
  await expect.poll(async () => (await lead())?.stage).toBe('emailed');
  await page.getByLabel('Sent on').fill(day());
  await page.getByLabel('Subject (optional)').fill('Any thoughts?');
  await page.getByRole('button', { name: 'Mark as sent' }).click();
  await expect.poll(lead).toEqual({ stage: 'followed_up', next_follow_up: null });
  expect(await sent()).toEqual([
    { business: 'Corner Garage', kind: 'first', subject: null, sent_on: day(-1) },
    { business: 'Corner Garage', kind: 'follow_up', subject: 'Any thoughts?', sent_on: day() },
  ]);

  await page.getByRole('link', { name: 'Next: Late Bakery' }).click();
  await expect(page.getByLabel('Lead name')).toHaveValue('Late Bakery');
  await expect(page.getByRole('link', { name: 'Next: Garden Shop' })).toBeVisible();
  await page.getByRole('link', { name: 'Leads' }).first().click();
  await expect(card(page)).toContainText('0 new, 1 follow-up');
  await expect(card(page)).toContainText(weekend ? 'No target at the weekend' : '1 of 2');
});

test('someone who opts out is never offered, emailed or deleted', async ({ page }) => {
  const email = await newUser('Careful');
  const { api, id, user_id } = await business(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube/leads');
  await page.getByRole('link', { name: /Corner Garage/ }).click();
  await page.getByRole('button', { name: 'They asked not to be contacted' }).click();
  await page.getByRole('button', { name: 'Stop contacting' }).click();
  await expect(page.getByText('Emails to them are blocked')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Call' })).toHaveCount(0);
  for (const name of ['Mark as sent', 'Delete lead', 'Make a client']) await expect(page.getByRole('button', { name })).toHaveCount(0);
  await page.getByRole('link', { name: 'Leads' }).first().click();
  await expect(page.getByRole('list', { name: 'Closed' })).toContainText('Do not contact');

  // The database refuses it as well, whatever the screen shows.
  const { data } = await api.from('leads').select('id, opted_out_on').eq('name', 'Corner Garage').single();
  expect(data!.opted_out_on).toBe(day());
  const { error } = await api.from('outreach').insert({ workspace_id: id, user_id, lead_id: data!.id, business: 'x', kind: 'first', sent_on: day() });
  expect(error?.code).toBe('42501');
});

test('a lead is added, found, and becomes a client', async ({ page }) => {
  const email = await newUser('Closer');
  const { api } = await business(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube/leads');
  await page.getByPlaceholder('Add a lead').fill('Blue Door Cafe');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Lead name')).toHaveValue('Blue Door Cafe');
  // An address that belongs to another lead is refused.
  await page.getByLabel('Email', { exact: true }).fill('garage@example.test');
  await expect(page.getByText('Another lead already has this email address')).toBeVisible();
  await page.getByLabel('Email', { exact: true }).fill('cafe@example.test');
  await expect.poll(async () => (await api.from('leads').select('email').eq('name', 'Blue Door Cafe').single()).data).toEqual({ email: 'cafe@example.test' });
  await page.getByRole('button', { name: 'Make a client' }).click();
  await expect(page.getByLabel('Client name')).toHaveValue('Blue Door Cafe');
  await expect(page.getByLabel('Email', { exact: true })).toHaveValue('cafe@example.test');
  await expect.poll(async () => (await api.from('leads').select('stage, clients(name)').eq('name', 'Blue Door Cafe').single()).data).toEqual({ stage: 'won', clients: { name: 'Blue Door Cafe' } });
});

test('a pasted list is added and counted as emailed in one go, and undone', async ({ page }) => {
  const email = await newUser('Paster');
  const { api } = await business(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube/leads');
  await page.getByRole('button', { name: 'Paste a list' }).click();
  const dialog = page.getByRole('dialog');
  // Two new businesses, one known but not yet emailed, one emailed before, one repeated.
  await dialog.getByLabel('Your list').fill(
    'Business\tEmail\tPhone\nBlue Door Cafe\tcafe@example.test\t011 555 0100\nGlass Works\tglass@example.test\t\nCorner Garage\tgarage@example.test\t\nLate Bakery\tbakery@example.test\t\nGlass Works\t\t'
  );
  await dialog.getByLabel('I already emailed these').check();
  await expect(dialog.getByRole('listitem')).toHaveText([/Blue Door Cafe.*New/, /Glass Works.*New/, /Corner Garage.*marked as emailed/, /Late Bakery.*already emailed/, /Glass Works.*twice/]);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeVisible();

  // Counting fails once: the leads are kept, and trying again does not repeat them.
  await page.route('**/rest/v1/outreach*', (route) => route.fulfill({ status: 500, json: { message: 'down' } }), { times: 1 });
  await dialog.getByRole('button', { name: 'Add 2, mark 1' }).click();
  await dialog.getByRole('button', { name: 'Mark 3 leads as emailed' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card(page)).toContainText('3 new, 0 follow-ups');
  const stages = async () => (await api.from('leads').select('name, stage').order('name')).data!.map((l) => `${l.name}: ${l.stage}`);
  await expect.poll(stages).toEqual(['Blue Door Cafe: emailed', 'Corner Garage: emailed', 'Garden Shop: new', 'Glass Works: emailed', 'Late Bakery: emailed']);
  expect((await api.from('outreach').select('business, kind, sent_on').order('business')).data).toEqual(
    ['Blue Door Cafe', 'Corner Garage', 'Glass Works'].map((business) => ({ business, kind: 'first', sent_on: day() }))
  );

  // Adding without emailing, then changing your mind.
  await page.getByRole('button', { name: 'Paste a list' }).click();
  await dialog.getByLabel('Your list').fill('info@tall-tree.example\nRed Barn');
  await dialog.getByLabel('I already emailed these').check();
  await dialog.getByRole('button', { name: 'Add 2 leads' }).click();
  await expect(page.getByRole('link', { name: /Tall tree/ })).toBeVisible();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('link', { name: /Tall tree|Red Barn/ })).toHaveCount(0);
  await expect.poll(async () => (await stages()).length).toBe(5);
  expect((await api.from('outreach').select('id')).data).toHaveLength(3);
});

test('the daily target can be changed and cleared', async ({ page }) => {
  const email = await newUser('Planner');
  const { api, id } = await business(email);
  await signIn(page, email);
  await page.goto('/w/lumina-cube/settings');
  const target = async () => (await api.from('workspaces').select('outreach_target').eq('id', id).single()).data!.outreach_target;
  for (const value of ['100', '']) {
    await page.getByLabel('Emails to send each weekday').fill(value);
    await page.locator('form', { has: page.getByLabel('Emails to send each weekday') }).getByRole('button', { name: 'Save' }).click();
    await expect.poll(target).toBe(value ? 100 : null);
  }
});
