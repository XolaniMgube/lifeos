-- ============================================================
-- LifeOS: leads, outreach emails and the daily email target
--
-- Additive only: two new tables and one optional setting on workspaces.
-- No existing row changes, except that the Lumina Cube workspace gets a
-- target of 10 emails each weekday.
-- Runs in one transaction. Re-running it is safe.
-- ============================================================

begin;

-- Emails to send each weekday. Empty means no target.
alter table public.workspaces add column if not exists outreach_target integer
  check (outreach_target between 1 and 1000);
grant update (outreach_target) on public.workspaces to authenticated;

create table if not exists public.leads (
  id               uuid primary key default gen_random_uuid(),
  workspace_id     uuid not null references public.workspaces (id),
  user_id          uuid not null references auth.users (id),
  name             text not null check (char_length(btrim(name)) between 1 and 120),
  stage            text not null default 'new'
                   check (stage in ('new', 'emailed', 'followed_up', 'replied', 'quote', 'meeting', 'won', 'no_response', 'not_interested')),
  priority         text check (priority in ('high', 'medium', 'low')),
  contact_person   text,
  email            text,
  email_confidence text check (email_confidence in ('confirmed', 'directory', 'uncertain')),
  phone            text,
  website          text check (website ~* '^https?://'),
  website_status   text check (website_status in ('none', 'outdated', 'basic', 'inactive', 'unclear')),
  socials          text,
  industry         text,
  location         text,
  source           text,
  pitch            text,
  offer            text,
  services         text,
  next_follow_up   date,
  latest_response  text,
  -- Set when they ask not to be contacted. Blocks new emails, below.
  opted_out_on     date,
  client_id        uuid,
  notes            text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, workspace_id),
  constraint leads_client_same_workspace
    foreign key (client_id, workspace_id) references public.clients (id, workspace_id) on delete set null (client_id)
);
create unique index if not exists leads_unique_name on public.leads (workspace_id, lower(btrim(name)));
-- One address, one lead: nobody gets the same cold email twice.
create unique index if not exists leads_unique_email on public.leads (workspace_id, lower(btrim(email))) where email is not null;

-- One row per email sent. The daily counter counts these.
create table if not exists public.outreach (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  user_id      uuid not null references auth.users (id),
  lead_id      uuid,
  -- Kept as it was, so the history survives if the lead is deleted.
  business     text not null,
  kind         text not null check (kind in ('first', 'follow_up')),
  subject      text,
  sent_on      date not null,
  created_at   timestamptz not null default now(),
  constraint outreach_lead_same_workspace
    foreign key (lead_id, workspace_id) references public.leads (id, workspace_id) on delete set null (lead_id)
);
create unique index if not exists outreach_once_a_day on public.outreach (lead_id, sent_on) where lead_id is not null;
create index if not exists outreach_day_idx on public.outreach (workspace_id, sent_on);

-- ── Leads: the same rules as clients, except that a lead who
--    opted out cannot be deleted, or the request would be forgotten.
drop trigger if exists leads_set_updated_at on public.leads;
create trigger leads_set_updated_at before update on public.leads
  for each row execute function public.set_lifeos_updated_at();

alter table public.leads enable row level security;
revoke all on public.leads from anon, authenticated;
grant select, insert, delete on public.leads to authenticated;
grant update (name, stage, priority, contact_person, email, email_confidence, phone, website, website_status, socials,
  industry, location, source, pitch, offer, services, next_follow_up, latest_response, opted_out_on, client_id, notes)
  on public.leads to authenticated;

drop policy if exists "leads: members read" on public.leads;
drop policy if exists "leads: members insert" on public.leads;
drop policy if exists "leads: members update" on public.leads;
drop policy if exists "leads: author or admin delete" on public.leads;
create policy "leads: members read" on public.leads for select to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('viewer')));
create policy "leads: members insert" on public.leads for insert to authenticated
  with check (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member')));
create policy "leads: members update" on public.leads for update to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('member')))
  with check (workspace_id in (select app_private.my_workspace_ids('member')));
create policy "leads: author or admin delete" on public.leads for delete to authenticated
  using (opted_out_on is null and (workspace_id in (select app_private.my_workspace_ids('admin'))
    or (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member')))));

-- ── Outreach: a log. Rows are added, or removed to undo a mistake, never edited.
alter table public.outreach enable row level security;
revoke all on public.outreach from anon, authenticated;
grant select, insert, delete on public.outreach to authenticated;

drop policy if exists "outreach: members read" on public.outreach;
drop policy if exists "outreach: members insert" on public.outreach;
drop policy if exists "outreach: author or admin delete" on public.outreach;
create policy "outreach: members read" on public.outreach for select to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('viewer')));
create policy "outreach: members insert" on public.outreach for insert to authenticated
  with check (user_id = (select auth.uid())
    and workspace_id in (select app_private.my_workspace_ids('member'))
    and exists (select 1 from public.leads l where l.id = lead_id and l.opted_out_on is null));
create policy "outreach: author or admin delete" on public.outreach for delete to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('admin'))
    or (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member'))));

update public.workspaces set outreach_target = 10
  where slug = 'lumina-cube' and kind = 'business' and has_clients and outreach_target is null;

commit;

-- The Data API caches the list of tables; ask it to look again.
notify pgrst, 'reload schema';
