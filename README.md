# Life OS

One application for personal life and for Lumina Cube Consulting: separate workspaces, one sign-in, and **My Day** to bring them together.

**Stack:** Next.js 16 (App Router), React 18, TypeScript, Tailwind, Zustand, Supabase (Postgres and Auth).

- [docs/PROGRESS.md](docs/PROGRESS.md): what is built, what is next, known issues
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how it works and why
- [docs/APP_BRIEF.md](docs/APP_BRIEF.md): short overview to give another AI assistant
- [CHANGELOG.md](CHANGELOG.md)

## Run it

```bash
npm install
cp .env.local.example .env.local   # then fill in your Supabase URL and key
npm run dev
```

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public key. Safe in the browser: Row Level Security protects the data |

Never put a service-role or secret key in this app.

## Run it against a local database

Needs Docker. This never touches the hosted project.

```bash
npm run db:start   # prints the API URL and ANON_KEY; applies every migration
psql postgresql://postgres:postgres@127.0.0.1:54462/postgres -f SEED_USER.sql   # edit the email and password first
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54461 NEXT_PUBLIC_SUPABASE_ANON_KEY=<ANON_KEY> npm run dev
```

A new account starts with a Personal workspace. Add Lumina Cube from the sidebar: **+ (New workspace) → Business**.

## Update a hosted database

1. Take a backup (Supabase dashboard → Database → Backups, or `npx supabase db dump`).
2. Preview with `npx supabase db push --remote --dry-run`, then apply with `npx supabase db push --remote`. Needs `npx supabase link` once. Only migrations not yet applied will run.
3. Deploy the app. Migrate first: the previous app version keeps working on the new schema, but the new version needs it.

Accounts are created in the dashboard (Authentication → Users → Add user → Auto Confirm) or with `SEED_USER.sql`. There is no public signup; also turn signups off under Authentication → Sign In / Providers.

## Checks

```bash
npm run lint
npm run typecheck
npm test           # unit tests
npm run test:db    # authorization tests (needs db:start)
npm run test:e2e   # browser tests in Chrome (needs db:start); refuses non-local databases
npm run build
```
