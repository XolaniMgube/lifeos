# Progress

**Current state:** Phases 0 and 1 complete. Connected to the hosted Supabase project `life-os` with all migrations applied (20 December 2026).
**Last finished:** goals and routines. Before that, the calendar: month view, meetings, blocked time, and the day's schedule on My Day; and moving Lumina Cube's operations from Notion into the app, which replaces it. Tasks, clients, projects, payments, running costs, leads, documents and time estimates are all in the hosted database. The Notion move is complete.
**Live app:** Vercel, deployed from `main`. Its two Supabase settings are built in, so changing them needs a redeploy.

## Hosted database

The app first used another Supabase project, `ogsokfbhejtjephqigir`. It was unreachable on 19 December 2026 and is not in the account the Supabase CLI is signed in to, so any tasks stored there were not carried over. `life-os` started empty. If the old project or a backup turns up, its tasks can still be imported.

## Phase 0: audit

**Found working and kept:** tasks, login, theme, visual identity, save-status feedback, Goals (replaced on 20 December 2026) and Training (switched off in `src/config/features.ts`).

| Finding | Outcome |
| --- | --- |
| No workspace concept; data tied to one user | Built in Phase 1 |
| 1 critical and 5 high dependency advisories, including Next.js | Fixed, 0 remaining |
| Dev server returned 500 (Google Fonts) | Fixed, fonts bundled |
| `npm run lint` broken; no tests | Fixed, 4 kinds of check |
| Real project URL and public key committed in `.env.local.example` | Replaced with placeholders; still in git history |
| `SEED_USER.sql` created accounts that could not sign in | Fixed |
| Lists silently stopped at 1000 rows | Fixed |
| Data reloaded on every tab focus | Fixed |
| Tasks finished between 00:00 and 02:00 counted for the previous day | Fixed |
| Redirects dropped refreshed session cookies | Fixed |
| No sign-out on phones | Fixed |
| Body text below AA contrast | Fixed |

## Phase 1: workspace foundation

- Workspaces, membership, four roles, database-level isolation
- Migration that files existing tasks and goals under Personal
- Lumina Cube workspace with its eight departments; twelve personal life areas
- Switcher, workspace navigation, overview, tasks, areas, settings, members
- My Day and All my tasks across workspaces
- Quick add (Alt+N), search (Ctrl/Cmd+K), task slide-over, phone navigation

## Moving Lumina Cube from Notion

One-time import; Notion then becomes an archive. No credentials are copied.

| Step | Contents | Status |
| --- | --- | --- |
| 1 Tasks | 12 new, 5 merged into existing ones | Done 19 December 2026 |
| 2 Clients and projects | 13 clients, 15 projects | Done 19 December 2026 |
| 3 Leads | 30 leads, follow-ups, email counter: 10 each weekday | Done 19 December 2026 |
| 4 Payments and running costs | 1 payment, 9 subscriptions | Done 19 December 2026 |
| 5 Documents | Price list, contracts checklist, security standard | Done 19 December 2026 |

## Backlog

**Phase 2, strategic planning.** Extend `goals` with parent, period (year, quarter, month, week), start date, success criteria and the six statuses; goal metrics; annual, quarterly, monthly and weekly planners; metric progress shown separately from task completion. A simple Goals page is done (20 December 2026); the owner wants it kept small, so add from this list only when asked.

**Phase 3, execution.** Private inbox and triage; projects, milestones, list and board; the eight task statuses and Critical priority; estimates, tags, dependencies; **Definition of Done** with required items and a recorded override; recurring tasks and templates; bulk actions.

**Phase 4, daily execution.** Done on 20 December 2026: time blocks separate from deadlines, month and day calendar with drag, conflicts, hours per day, My Day schedule with "now". Still open: week view and resizing, repeating meetings, reminders; availability profiles (Telkom office, home, weekend, leave), which the owner does not need for now because their days have no fixed pattern; three primary outcomes.

**Phase 5, review and learning.** Planning and review wizards with history; learning programs; habits and routines (done 20 December 2026); notifications; reports.

**Requested from the owner's December lists (19 December 2026), not finished.**
- "Speaking" and "Reading" became daily routines on 20 December 2026
- Automated outreach email (the owner wants to send by hand for now), to raise the target from 10 to 100 a weekday. Leads already record opt-outs and every email sent. Still needs consent, opt-out and contact history from the start (POPIA section 69). Legal advice first

**Later.** CRM, invoices, Google Calendar sync, AI-assisted planning.

## Acceptance tests from the brief

| Test | Status |
| --- | --- |
| 1 Workspace isolation | Passing, automated |
| 2 Combined daily view | Passing for due dates; time blocks arrive in Phase 4 |
| 3 Planning, 4 Definition of Done, 5 Time blocking, 6 Inbox, 7 Recurrence, 8 Reviews | Not started |
| 9 Existing functionality | Passing. Goals and Training were checked by switching them on temporarily |
| 10 Quality | Passing |

## Known limitations

- Other people's changes appear after a reload; there is no live sync.
- New members need an account made in the Supabase dashboard; no email invitations.
- "Today" follows the device's time zone. The workspace time zone and currency are stored but not used yet.
- Goals shows only your own goals and only for the default personal workspace.
- Goals and Training still use the older visual style.
- React 18 support ends with Next.js 17; plan the move to React 19.
