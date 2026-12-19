import { execFileSync } from 'node:child_process';
import { defineConfig } from '@playwright/test';

// Keys come from the running local stack, never from .env.local, so these tests
// cannot reach a hosted project.
function localStack() {
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const status = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(status.API_URL)) throw new Error('End-to-end tests only run against local Supabase.');
  return status;
}

process.env.E2E_STACK ??= JSON.stringify(localStack());
const stack = JSON.parse(process.env.E2E_STACK);
const port = 3210;

export default defineConfig({
  testDir: './e2e',
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: `http://localhost:${port}`,
    channel: 'chrome',
    trace: 'retain-on-failure',
    timezoneId: 'Africa/Johannesburg',
  },
  webServer: {
    command: `npx next build --webpack && npx next start -p ${port}`,
    url: `http://localhost:${port}/login`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      NEXT_DIST_DIR: '.next-e2e',
      NEXT_PUBLIC_SUPABASE_URL: stack.API_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: stack.ANON_KEY,
    },
  },
});
