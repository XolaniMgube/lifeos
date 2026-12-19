# Life OS: structure brief

For an AI assistant that will write build prompts for the coding agent working in this repository. It describes the app as of 19 December 2026. The agent can read the code, so prompts should say **what** to build and **what the data means**, not which files to edit.

## What the app is

A private web app with one user today. It keeps separate **workspaces** (Personal, Lumina Cube, Telkom) and combines them in **My Day**. Lumina Cube is the owner's web development consultancy in South Africa. Telkom is their employer. Currency is ZAR and the time zone is Africa/Johannesburg.

**Stack:** Next.js 16 (App Router), React 18, TypeScript, Tailwind 3, Zustand 5, Supabase (Postgres 17, Auth, Row Level Security). The browser talks to Supabase directly; there are no API routes, server jobs or email sending yet.

## What exists

| Screen | Route | Does |
| --- | --- | --- |
| My Day | `/` | Today's tasks across workspaces, seven-day strip, drag to reschedule, progress |
| All my tasks | `/tasks` | Views (open, today, upcoming, completed), search, filters |
| Overview | `/w/[workspace]` | Headline numbers, tasks needing attention, open work by department, completions chart |
| Tasks | `/w/[workspace]/tasks` | The same task list, filtered to one workspace |
| Projects | `/w/[workspace]/projects`, `…/projects/[project]` | Grouped by stage; next action, tasks, dates, links, notes |
| Clients | `/w/[workspace]/clients`, `…/clients/[client]` | Contact details, relationship, their projects. Only where the workspace has clients |
| Leads | `/w/[workspace]/leads`, `…/leads/[lead]` | Grouped by what to do next; offer, pitch, email history, follow-up date, opt-out, weekday email target, adding many leads from a pasted list. Only where the workspace has clients |
| Money | `/w/[workspace]/money` | Payments by tax year, money owed, gaps to fix, running costs, spreadsheet download. Owner and administrators only, where the workspace has clients |
| Documents | `/w/[workspace]/documents`, `…/documents/[document]` | Price lists, checklists and standards in Markdown, with category, version, review date, search and printing |
| Departments / Life areas | `/w/[workspace]/areas` | Add, rename, reorder, archive |
| Settings | `/w/[workspace]/settings`, `/settings` | Name, colour, members and roles; account and theme |

Also: quick add (Alt+N), search (Ctrl+K), task side panel, undo, phone layout. Goals and gym pages exist but are switched off.

**Does not exist:** invoices, sending email, subtasks, tags, time estimates, recurring tasks, file uploads, notifications.

## Data model

| Table | Columns that matter | Notes |
| --- | --- | --- |
| `workspaces` | name, slug, kind (`personal`, `business`), color, currency, timezone, has_clients, outreach_target, archived_at | Personal ones can never have a second member |
| `workspace_members` | workspace_id, user_id, role (`owner`, `admin`, `member`, `viewer`) | |
| `areas` | workspace_id, name, description, sort_order, archived_at | Called departments in business workspaces |
| `tasks` | workspace_id, area_id, title, notes, status (`open`, `done`, `cancelled`), priority (`high`, `medium`, `low`), due_date, completed_at, assignee_id, goal_id, project_id | Dates are `YYYY-MM-DD`, without a time |
| `clients` | workspace_id, name, contact_person, email, phone, industry, location, website, source, relationship, last_contact, notes | Names are unique in a workspace |
| `projects` | workspace_id, client_id, name, status (`prospect`, `scoping`, `active`, `waiting`, `delivered`, `maintenance`, `stalled`, `dropped`), next_action, type, payment_status (`paid`, `partial`, `outstanding`, `portfolio`), quoted, referral_cut, booked_under, started_on, delivered_on, live_url, repo_url, stack, notes | Tasks link to it through `project_id` |
| `leads` | workspace_id, name, stage (`new`, `emailed`, `followed_up`, `replied`, `quote`, `meeting`, `won`, `no_response`, `not_interested`), priority, contact_person, email, email_confidence, phone, website, website_status, socials, industry, location, source, pitch, offer, services, next_follow_up, latest_response, opted_out_on, client_id, notes | Names and emails are unique in a workspace |
| `outreach` | workspace_id, lead_id, business, kind (`first`, `follow_up`), subject, sent_on | One row per email sent; the daily count comes from it |
| `payments` | workspace_id, project_id, reference, amount, received_on, paid_into (`business`, `personal`, `cash`), tax_treatment (`company`, `personal`, `undeclared`, `loan`, `review`), invoice_issued, proof_on_file, notes | Owner and administrators only |
| `running_costs` | workspace_id, name, category, billing (`monthly`, `annual`, `usage`, `free`), amount, notes | Owner and administrators only |
| `documents` | workspace_id, name, category, version, reviewed_on, body (Markdown) | Names are unique in a workspace |
| `goals` | workspace_id, title, status, horizon, target_date, metric fields | Screen switched off |
| `profiles` | display_name, email | |
| `gym_sessions` | personal only | Screen switched off |

**Lumina Cube departments:** Executive and Strategy; Sales and Business Development; Marketing and SEO; Client Projects and Delivery; Product Development; Finance; Business Operations; People and Team Management.

## Rules every new feature must follow

1. **Every business record belongs to one workspace** (`workspace_id`), with Row Level Security based on membership and role. A link between two records must be impossible across workspaces, enforced in the database.
2. **Schema changes are new migration files**, tested locally first. Existing data is never deleted or overwritten. The owner approves each change to the live database.
3. **No passwords, API keys, client logins or card numbers** in records, notes or prompts. Store where a credential is kept, not the credential.
4. **No invented data.** No sample records or made-up figures. A feature counts as done only when it saves real data.
5. **The interface stays light and low-glare**, because bright screens strain the owner's eyes. Reuse the existing components, and make it work on a phone and by keyboard.
6. New rules get automated tests, including one showing that someone outside the workspace cannot read the records.

## Already planned

Milestones, task estimates, recurring tasks, then calendar time blocks. Automated outreach email must record consent, opt-outs and past contact (POPIA section 69). Details: `docs/PROGRESS.md`.

## How to write the prompts

Write **one prompt per feature**, in the order they depend on each other (clients before projects, projects before finances). For each one give:

1. **Purpose:** what the owner uses it for, in two sentences.
2. **Source:** the Notion database name and how many records it has.
3. **Fields:** name, Notion type, whether it is always filled in, and every option of each select or status field, spelled exactly.
4. **Relations, rollups and formulas:** what links to what, one or many, and the formula in words.
5. **Views in use:** grouping, filters and sorting, such as a board by status.
6. **Records to import:** a table or CSV with one row per record. Use record names for links, `YYYY-MM-DD` for dates and plain numbers for amounts. Leave unknown values empty.
7. **Page content:** whether records have text inside them that must be kept, and a short example.
8. **Open questions:** anything unclear, duplicated or out of date. List it; do not guess.

For Notion to-dos, include status, due date, priority and related client or project. The coding agent compares them with tasks already in the app before adding any.
