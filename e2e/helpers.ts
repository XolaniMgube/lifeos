import { expect, type Page } from '@playwright/test';
import { createClient } from '@supabase/supabase-js';

// supabase-js expects a WebSocket even when realtime is unused; Node 20 has none.
globalThis.WebSocket ??= class {} as unknown as typeof WebSocket;

const stack = JSON.parse(process.env.E2E_STACK!);
const PASSWORD = 'local-test-password';
const admin = createClient(stack.API_URL, stack.SERVICE_ROLE_KEY, { auth: { persistSession: false } });

/** A signed-in API client: what someone could do by calling the API directly. */
export async function apiAs(email: string) {
  const client = createClient(stack.API_URL, stack.ANON_KEY, { auth: { persistSession: false } });
  const { error } = await client.auth.signInWithPassword({ email, password: PASSWORD });
  if (error) throw error;
  return client;
}

export async function newUser(name: string) {
  const email = `${name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  const { error } = await admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true, user_metadata: { full_name: name } });
  if (error) throw error;
  return email;
}

export async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(/Good (morning|afternoon|evening)/);
}

export async function addWorkspace(email: string, name = 'Lumina Cube') {
  const api = await apiAs(email);
  await api.rpc('ensure_my_account');
  const { data, error } = await api.rpc('create_workspace', { p_name: name, p_kind: 'business', p_color: 'blue' });
  if (error) throw error;
  return { api, id: data as string };
}

/** Waits until the database, not just the screen, holds the expected value. */
export async function expectRow(email: string, title: string, expected: Record<string, unknown>) {
  const api = await apiAs(email);
  await expect
    .poll(async () => (await api.from('tasks').select('*').eq('title', title)).data)
    .toEqual([expect.objectContaining(expected)]);
}

export const day = (offset = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Johannesburg' }).format(d);
};
