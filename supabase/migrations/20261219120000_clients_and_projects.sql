-- ============================================================
-- LifeOS: clients and projects
--
-- Additive only: two new tables, one optional column on tasks and one setting
-- on workspaces. No existing row is rewritten, except that the Lumina Cube
-- workspace gets its "works with clients" setting switched on.
-- Runs in one transaction. Re-running it is safe.
-- ============================================================

begin;

-- Clients, quotes and payment status only appear where this is on.
alter table public.workspaces add column if not exists has_clients boolean not null default false;
grant update (has_clients) on public.workspaces to authenticated;

create table if not exists public.clients (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.workspaces (id),
  user_id        uuid not null references auth.users (id),
  name           text not null check (char_length(btrim(name)) between 1 and 120),
  contact_person text,
  email          text,
  phone          text,
  industry       text,
  location       text,
  website        text check (website ~* '^https?://'),
  source         text,
  relationship   text check (relationship in ('active', 'dormant', 'past', 'prospect', 'ended')),
  last_contact   date,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, workspace_id)
);
create unique index if not exists clients_unique_name on public.clients (workspace_id, lower(btrim(name)));

create table if not exists public.projects (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.workspaces (id),
  user_id        uuid not null references auth.users (id),
  client_id      uuid,
  name           text not null check (char_length(btrim(name)) between 1 and 120),
  status         text not null default 'active'
                 check (status in ('prospect', 'scoping', 'active', 'waiting', 'delivered', 'maintenance', 'stalled', 'dropped')),
  next_action    text,
  type           text,
  payment_status text check (payment_status in ('paid', 'partial', 'outstanding', 'portfolio')),
  quoted         numeric(12, 2) check (quoted >= 0),
  referral_cut   numeric(12, 2) check (referral_cut >= 0),
  booked_under   text,
  started_on     date,
  delivered_on   date,
  live_url       text check (live_url ~* '^https?://'),
  repo_url       text check (repo_url ~* '^https?://'),
  stack          text,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (id, workspace_id),
  constraint projects_client_same_workspace
    foreign key (client_id, workspace_id) references public.clients (id, workspace_id) on delete set null (client_id)
);
create unique index if not exists projects_unique_name on public.projects (workspace_id, lower(btrim(name)));
create index if not exists projects_client_idx on public.projects (client_id) where client_id is not null;

-- Deleting a project keeps its tasks and only clears the link.
alter table public.tasks add column if not exists project_id uuid;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_project_same_workspace') then
    alter table public.tasks add constraint tasks_project_same_workspace
      foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete set null (project_id);
  end if;
end;
$$;
create index if not exists tasks_project_idx on public.tasks (project_id) where project_id is not null;

-- ── Access: the same rules as tasks ──────────────────────────
do $$
declare t text;
begin
  foreach t in array array['clients', 'projects'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_lifeos_updated_at()',
      t || '_set_updated_at', t);

    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);

    execute format('drop policy if exists %I on public.%I', t || ': members read', t);
    execute format('drop policy if exists %I on public.%I', t || ': members insert', t);
    execute format('drop policy if exists %I on public.%I', t || ': members update', t);
    execute format('drop policy if exists %I on public.%I', t || ': author or admin delete', t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using (workspace_id in (select app_private.my_workspace_ids('viewer')))$p$, t || ': members read', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check (user_id = (select auth.uid())
        and workspace_id in (select app_private.my_workspace_ids('member')))$p$, t || ': members insert', t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using (workspace_id in (select app_private.my_workspace_ids('member')))
      with check (workspace_id in (select app_private.my_workspace_ids('member')))$p$, t || ': members update', t);
    execute format($p$create policy %I on public.%I for delete to authenticated
      using (workspace_id in (select app_private.my_workspace_ids('admin'))
        or (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member'))))$p$,
      t || ': author or admin delete', t);
  end loop;
end;
$$;

-- Column grants keep id, author and workspace out of reach of updates.
grant update (name, contact_person, email, phone, industry, location, website, source, relationship, last_contact, notes)
  on public.clients to authenticated;
grant update (client_id, name, status, next_action, type, payment_status, quoted, referral_cut, booked_under,
  started_on, delivered_on, live_url, repo_url, stack, notes)
  on public.projects to authenticated;

update public.workspaces set has_clients = true where slug = 'lumina-cube' and kind = 'business' and not has_clients;

commit;

-- The Data API caches the list of tables; ask it to look again.
notify pgrst, 'reload schema';
