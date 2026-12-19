# Changelog

## 2026-12-19: Documents

### Added
- Documents in every workspace, for price lists, checklists and standards: headings, lists, tables, quotes and links, written as Markdown with a preview
- Category, version and last-reviewed date; search looks inside the text, also from Ctrl+K
- "Print or PDF" prints the document without the rest of the app
- Saving is refused if a newer version was saved on another device. Unsaved changes survive moving around the app

## 2026-12-19: Leads and daily email target

### Added
- Leads, for workspaces with clients: grouped by what they need (follow up now, in conversation, to email, waiting, closed), with the offer, pitch, contact details and email history
- "Paste a list" adds up to 200 leads at once from lines, spreadsheet rows or a table, skips ones already there, and can count them all as emailed on a day. Undo reverses the whole list
- "Mark as sent" records an email sent by hand and plans one follow-up a week later, with Undo
- Emails today against a weekday target, on My Day, the overview and the Leads page. The target is in workspace settings
- "They asked not to be contacted" blocks further emails; the database enforces it
- A lead can be made into a client, with its contact details copied

## 2026-12-19: Payments and running costs

### Added
- Money page, for the owner and administrators of workspaces with clients: payments by South African tax year, what is still owed, and running costs per month
- "To check" lists payments with missing details, projects marked paid with no payment recorded, and projects whose payments already cover the quote
- Download a tax year's payments as a spreadsheet
- Project pages show what was received and what is still owed
- The owner's photo as the browser and phone icon

## 2026-12-19: Clients and projects

### Added
- Projects in every workspace: status, next action, tasks, dates, links and notes. A next action can be turned into a task
- Clients, quotes and payment status, for workspaces with "This workspace has clients" switched on in their settings
- Tasks can belong to a project, with a project filter and the project's name on task rows
- Overview lists the projects underway; search finds projects and clients

## 2026-12-19: Interface refresh

### Added
- Floating header: My Day, tasks, the current workspace and settings in the centre, with the current one as a labelled pill; search, new task and account menu on the right
- My Day week strip: choose a day to see its work, or drag a task onto it to reschedule
- One-click "Tomorrow" and "Today" on task rows, and Undo after completing, reopening or moving a task
- Workspace overview: headline numbers that open the matching tasks, and tasks completed over 14 days
- Sidebar lists every workspace with its colour, pages and open tasks (red when something is overdue), plus today's progress. It replaces the switcher menu on desktop
- Links can open a task view directly (`?view=completed`)

### Changed
- Neutral low-glare greys replace the yellow-beige ones
- One typeface (Geist). Larger text: task titles 15px, nothing below 12px. Fraunces removed
- Task lists are denser, with aligned columns on wide screens
- Every page starts at the same left edge

## 2026-12-19: Soft light theme

- New default theme: warm, low-glare light with no pure white or black. Dark remains available
- Panels and dialogs dim the page more gently
- Next.js development badge moved off the account menu

## 2026-12-19: Workspace foundation (Phase 1)

### Added
- Personal and business workspaces with roles, enforced by Row Level Security
- Workspace switcher, overviews, life areas and departments, members, settings
- My Day across workspaces, with workspace filters
- Quick add, search, task slide-over, collapsible sidebar, phone navigation
- Local Supabase setup; unit, authorization and browser tests; ESLint

### Changed
- Tasks use editable areas instead of five fixed ones. Existing values are mapped, and the old column is kept: health → Health and fitness, finance → Personal finances, growth → Personal development, work → Career development, personal → Life administration
- Edits save only the changed fields, survive a failed save and can be retried
- `SCHEMA.sql` and `SUPABASE_MIGRATION.sql` moved to `supabase/migrations`
- `middleware.ts` is now `proxy.ts`, as Next.js 16 expects
- Next.js 16.5; fonts bundled with the app

### Fixed
- See the audit table in `docs/PROGRESS.md`

### Database
- `20261219090000_workspace_foundation.sql`, `20261219090100_lumina_cube_workspace.sql`
