# Architecture

## Shape

| Part | Where | Notes |
| --- | --- | --- |
| Session gate | `src/proxy.ts` | Redirects signed-out requests to `/login` |
| Loading | `components/DataProvider.tsx` → `store/actions.ts` → `lib/db.ts` | Loads everything the user may see once per sign-in |
| State | `store/useStore.ts` (data), `store/useUi.ts` (panels, save status) | Each task is stored once; every screen is a filtered view of that list |
| Changes | `store/actions.ts` | The only route for writing tasks, areas, workspaces and members |
| Database mapping | `lib/db.ts` | The only file that knows column names |
| Pure rules | `lib/tasks.ts`, `lib/workspaces.ts`, `lib/dates.ts`, `lib/patchQueue.ts`, `lib/leads.ts`, `lib/leadPaste.ts`, `lib/markdown.ts`, `lib/calendar.ts`, `lib/goals.ts`, `lib/routines.ts` | Unit tested |
| Shell | `components/shell` | Header, sidebar, phone navigation, search |

Routes: `/` My Day, `/calendar` month and day, `/tasks` all my tasks, `/goals` goals and routines, `/w/[workspace]` overview, `/w/[workspace]/tasks|projects|clients|leads|money|documents|areas|settings`, `/w/[workspace]/projects/[project]`, `/w/[workspace]/clients/[client]`, `/w/[workspace]/leads/[lead]`, `/w/[workspace]/documents/[document]`, `/settings` account.

## Data model

- **workspaces**: `personal` or `business`. Each person has one default personal workspace.
- **workspace_members**: role per person per workspace.
- **areas**: shown as life areas in personal workspaces and departments in business ones.
- **tasks**: belong to one workspace, optionally to one area and one goal. Tasks may have an assignee and the time they need, in `estimate_minutes`.
- **projects**: belong to one workspace, optionally to a client. Tasks may belong to a project. `next_action` is one line of text; screens fall back to the first open task.
- **clients**: belong to one workspace. Shown only where `workspaces.has_clients` is on, as are quotes and payment status.
- **payments**: one row per deposit, optionally for a project. Unknown details stay empty so the Money page can list them. The tax year is worked out from `received_on`, never stored.
- **running_costs**: subscriptions and services. `amount` is per year when `billing` is `annual`, otherwise per month.
- **leads**: businesses to approach. Names and email addresses are unique in a workspace. `client_id` is set when one becomes a client.
- **outreach**: one row per email sent, at most one per lead per day. The daily count and history come from it; there is no stored counter. Rows are added or removed, never edited. `workspaces.outreach_target` is the weekday target.
- **documents**: Markdown text with a category, version and review date. Names are unique in a workspace.
- **events**: meetings and focus time, on one day, with a start and an end. Focus time may be for a task, and moves with it to another workspace. Days and times are local, without a time zone, like due dates.
- **goals**: belong to one workspace. `metric_label` says what is counted; `ZAR` means an amount of money. Status `paused` is shown as "Later".
- **routines**, **routine_checks**: belong to a person, not a workspace, and are visible to nobody else. A check is one row per day done; a missed day has no row. A routine may link to one of the person's own goals.
- **profiles**: display name and email, visible to people who share a workspace.
- **gym_sessions**: belong to a person, not a workspace.

## Permissions

| | Viewer | Member | Admin | Owner |
| --- | --- | --- | --- | --- |
| Read the workspace | ✓ | ✓ | ✓ | ✓ |
| Create and edit tasks, goals, projects, clients, leads, documents | | ✓ | ✓ | ✓ |
| Add events; change or delete their own | | ✓ | ✓ | ✓ |
| Change or delete other people's events | | | ✓ | ✓ |
| Delete, or move to another workspace | | own | ✓ | ✓ |
| See and edit payments and running costs | | | ✓ | ✓ |
| Manage areas, members, name | | | ✓ | ✓ |
| Add or remove owners, archive | | | | ✓ |

Postgres enforces all of this; the interface only mirrors it. `supabase/tests/database/workspace_isolation.test.sql` proves it by attacking each boundary.

## Decisions

1. **Membership-based Row Level Security replaced "own rows only".** Policies are OR-ed, so keeping the old ones would have let a removed member keep reading tasks they wrote.
2. **Personal workspaces cannot have a second member.** A trigger refuses it, even for the owner, so a mistaken invitation cannot expose private data.
3. **Composite foreign keys keep links inside one workspace.** `(area_id, workspace_id)`, `(goal_id, workspace_id)`, `(project_id, workspace_id)`, `(client_id, workspace_id)`, `(task_id, workspace_id)` and `(workspace_id, assignee_id)` make a cross-workspace link impossible rather than merely hidden. Cross-workspace references (Phase 5, learning) will need their own table and policy.
4. **Helper functions live in `app_private`**, which the API does not expose. Only three functions are callable: `ensure_my_account`, `create_workspace`, `add_workspace_member`.
5. **Column grants** stop clients changing a workspace's kind, creator or default flag.
6. **Old `area` text columns stay**, unused for tasks, so the migration can be reversed. Drop them once Phase 2 replaces the Goals page.
7. **Training stays personal.** Attaching sessions to a workspace would only widen who could ever see them.
8. **Edits send changed fields only**, merged and in order per task. Two people editing different fields do not overwrite each other.
9. **Native `<dialog>`, no component library.** It supplies focus trapping, Escape and focus return.
10. **Fonts are bundled.** Fetching them from Google at build time broke both dev and production builds.
11. **Clients are a workspace setting, not part of being a business.** Telkom is a business workspace where the owner is an employee, so client and money fields would only be in the way.
12. **Code may be ahead of the hosted database.** If the routine tables are missing, there are no routines and saving one shows an error. Remove this allowance (`readIfPresent`) once the migration is applied everywhere.
13. **Payments are saved with a button, not while typing.** Half an amount is a wrong amount in a tax record. Deleting a project keeps its payments for the same reason.
14. **An opt-out outlives everything.** While `opted_out_on` is set, Postgres refuses new outreach rows for that lead and refuses to delete it, so nobody is written to again by accident.
15. **The app does not send email.** The owner sends by hand and records it, one by one or with a pasted list (`lib/leadPaste.ts`). Sending from the app needs legal advice on consent first (POPIA section 69).
16. **Documents are saved as a whole, with a button.** The save names the version it started from (`updated_at`), and Postgres finds no row if a newer one exists. Autosaving a price list while someone rearranges it would publish half-finished text.
17. **Markdown is read by `lib/markdown.ts`, not a package.** It covers what the documents use and produces data, never HTML, so text in a document cannot run anything.
18. **Tailwind does not scan `src/lib`.** Patterns there were mistaken for class names and broke the development server's styles.

## Design system

Tokens are CSS variables in `src/app/globals.css`, exposed through `tailwind.config.js`. Use `.card`, `.btn`, `.field`, `.label`, `.chip`, `.segmented`, `.section-title` and `.count` rather than restyling.

- The default light theme is deliberately low-glare because bright screens strain the owner's eyes. Do not introduce pure white, pure black or large saturated areas.
- Text and status colours meet WCAG AA in both themes.
- Workspace colour is a small accent (`--ws`) and always appears beside the workspace name.
- Surfaces step from dim to bright: `base` (page), `surface` (header, sidebar, cards), `raised` (focus card, fields, dialogs). `pill` marks the current page in the header.
- One typeface, Geist. Sizes: `2xs` 12, `xs` 13 (details), `ui` 14 (controls), `sm` 15 (task titles, body). Nothing smaller than 12px.
- One-click task changes from a list go through `quickEdit`, which animates the list and offers Undo. Anything dragged must also be possible by click or in the task panel.
- Write class names in full. Tailwind drops names assembled at runtime.
18. **Blocked time is separate from the due date.** A task is due on one day but may be worked on over several, so time lives in `events`. A day's load is its events plus what its due tasks still need after the time already blocked for them.
19. **Routines are not tasks.** They repeat, are never overdue and show no streak, so a missed day costs nothing. The app loads the last five weeks of checks; older ones stay in the database.
20. **Other devices are followed by reading again, not by a live connection.** `sync` runs on returning to the app and every two minutes while it is visible. It waits while a dialog is open or anything is unsaved, and drops its answer if something changed here meanwhile, so it can never undo what is being typed.
