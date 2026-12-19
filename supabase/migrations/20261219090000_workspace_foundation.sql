-- ============================================================
-- LifeOS: workspace foundation (Phase 1)
--
-- Adds workspaces, membership, roles and areas, then attaches every existing
-- task and goal to its owner's personal workspace.
--
-- Additive only: no table, column or row is dropped or rewritten. The old
-- tasks.area / goals.area text columns stay as they were.
-- Runs in one transaction, so a failure leaves the database unchanged.
-- Re-running it is safe.
-- ============================================================

begin;

-- ── Preflight ────────────────────────────────────────────────
-- Backfilling rewrites task rows, which re-checks the NOT VALID constraints.
-- Report unexpected values clearly rather than failing halfway.
do $$
declare bad integer;
begin
  select count(*) into bad from public.tasks
  where status not in ('open', 'done', 'cancelled')
     or priority not in ('high', 'medium', 'low')
     or (area is not null and area not in ('health', 'finance', 'growth', 'work', 'personal'));
  if bad > 0 then
    raise exception '% task(s) have an unrecognised status, priority or area. Correct them, then run this again. Nothing was changed.', bad;
  end if;
end;
$$;

-- Helpers live outside "public" so the Data API never exposes them.
create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated;

-- ── Tables ───────────────────────────────────────────────────
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 80),
  email        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.workspaces (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 80),
  slug        text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  kind        text not null check (kind in ('personal', 'business')),
  color       text not null default 'green'
              check (color in ('green', 'blue', 'amber', 'violet', 'rose', 'slate')),
  currency    text not null default 'ZAR' check (currency ~ '^[A-Z]{3}$'),
  timezone    text not null default 'Africa/Johannesburg',
  is_default  boolean not null default false,
  created_by  uuid not null references auth.users (id),
  archived_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  constraint workspaces_default_is_personal check (not is_default or kind = 'personal'),
  constraint workspaces_default_not_archived check (not is_default or archived_at is null),
  unique (created_by, slug)
);

-- One default personal workspace per person; more personal workspaces are allowed.
create unique index if not exists workspaces_one_default_per_user
  on public.workspaces (created_by) where is_default;

create table if not exists public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id      uuid not null references auth.users (id) on delete cascade,
  role         text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at   timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index if not exists workspace_members_user_idx on public.workspace_members (user_id);

-- "Life areas" in a personal workspace, "departments" in a business one.
create table if not exists public.areas (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name         text not null check (char_length(btrim(name)) between 1 and 80),
  description  text,
  sort_order   integer not null default 0,
  legacy_key   text,  -- value used by the old tasks.area / goals.area columns
  archived_at  timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, workspace_id)  -- target for same-workspace foreign keys
);
create unique index if not exists areas_unique_name on public.areas (workspace_id, lower(btrim(name)));

alter table public.tasks add column if not exists workspace_id uuid references public.workspaces (id);
alter table public.tasks add column if not exists area_id uuid;
alter table public.tasks add column if not exists assignee_id uuid;
alter table public.goals add column if not exists workspace_id uuid references public.workspaces (id);
alter table public.goals add column if not exists area_id uuid;

-- ── Role helpers ─────────────────────────────────────────────
create or replace function app_private.role_rank(p_role text)
returns integer language sql immutable set search_path = ''
as $$ select case p_role when 'owner' then 4 when 'admin' then 3 when 'member' then 2 when 'viewer' then 1 else 0 end $$;

-- SECURITY DEFINER so policies can read membership without recursing into RLS.
create or replace function app_private.my_workspace_ids(p_min_role text)
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select m.workspace_id from public.workspace_members m
  where m.user_id = (select auth.uid())
    and app_private.role_rank(m.role) >= app_private.role_rank(p_min_role)
$$;

create or replace function app_private.has_role(p_workspace uuid, p_min_role text)
returns boolean language sql stable security definer set search_path = ''
as $$ select p_workspace in (select app_private.my_workspace_ids(p_min_role)) $$;

create or replace function app_private.my_co_member_ids()
returns setof uuid language sql stable security definer set search_path = ''
as $$
  select m.user_id from public.workspace_members m
  where m.workspace_id in (select app_private.my_workspace_ids('viewer'))
$$;

-- ── Provisioning ─────────────────────────────────────────────
create or replace function app_private.seed_areas(p_workspace uuid, p_kind text)
returns void language sql security definer set search_path = ''
as $$
  insert into public.areas (workspace_id, name, legacy_key, sort_order)
  select p_workspace, v.name, v.legacy_key, v.sort_order
  from (values
    ('personal', 'Career development', 'work', 1),
    ('personal', 'Education and learning', null, 2),
    ('personal', 'Professional certifications', null, 3),
    ('personal', 'Personal finances', 'finance', 4),
    ('personal', 'Health and fitness', 'health', 5),
    ('personal', 'Habits and routines', null, 6),
    ('personal', 'Personal development', 'growth', 7),
    ('personal', 'Communication and public speaking', null, 8),
    ('personal', 'Personal projects', null, 9),
    ('personal', 'Life administration', 'personal', 10),
    ('personal', 'Relationships and family', null, 11),
    ('personal', 'Leisure and rest', null, 12),
    ('business', 'Executive and Strategy', null, 1),
    ('business', 'Sales and Business Development', null, 2),
    ('business', 'Marketing and SEO', null, 3),
    ('business', 'Client Projects and Delivery', null, 4),
    ('business', 'Product Development', null, 5),
    ('business', 'Finance', null, 6),
    ('business', 'Business Operations', null, 7),
    ('business', 'People and Team Management', null, 8)
  ) as v (kind, name, legacy_key, sort_order)
  where v.kind = p_kind
  on conflict do nothing
$$;

create or replace function app_private.new_workspace(
  p_owner uuid, p_name text, p_kind text, p_color text, p_default boolean
)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare
  v_id   uuid;
  v_base text := coalesce(nullif(btrim(regexp_replace(lower(btrim(p_name)), '[^a-z0-9]+', '-', 'g'), '-'), ''), 'workspace');
  v_slug text := v_base;
  v_n    integer := 1;
begin
  while exists (select 1 from public.workspaces where created_by = p_owner and slug = v_slug) loop
    v_n := v_n + 1;
    v_slug := v_base || '-' || v_n;
  end loop;

  insert into public.workspaces (name, slug, kind, color, is_default, created_by)
  values (btrim(p_name), v_slug, p_kind, p_color, p_default, p_owner)
  returning id into v_id;

  insert into public.workspace_members (workspace_id, user_id, role) values (v_id, p_owner, 'owner');
  perform app_private.seed_areas(v_id, p_kind);
  return v_id;
end;
$$;

-- Creates the profile and default personal workspace once; returns the workspace.
create or replace function app_private.provision_account(p_user uuid)
returns uuid language plpgsql security definer set search_path = ''
as $$
declare v_id uuid;
begin
  -- Two tabs signing in together must not both create a workspace.
  perform pg_advisory_xact_lock(hashtextextended('lifeos-provision:' || p_user::text, 0));

  insert into public.profiles (id, email, display_name)
  select u.id, u.email, left(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), 80)
  from auth.users u where u.id = p_user
  on conflict (id) do nothing;

  select id into v_id from public.workspaces where created_by = p_user and is_default;
  if v_id is null then
    v_id := app_private.new_workspace(p_user, 'Personal', 'personal', 'green', true);
  end if;
  return v_id;
end;
$$;

-- ── Guards ───────────────────────────────────────────────────
create or replace function app_private.guard_member()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare v_kind text; v_creator uuid;
begin
  if tg_op in ('INSERT', 'UPDATE') then
    select kind, created_by into v_kind, v_creator from public.workspaces where id = new.workspace_id;
    if v_kind = 'personal' and new.user_id <> v_creator then
      raise exception 'Personal workspaces are private and cannot have other members.' using errcode = '42501';
    end if;
  end if;

  if tg_op in ('UPDATE', 'DELETE') and old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner') then
    -- Locking the workspace stops two owners leaving at the same moment. No row
    -- means the whole workspace is being deleted, which is allowed.
    perform 1 from public.workspaces where id = old.workspace_id for update;
    if found and not exists (
      select 1 from public.workspace_members
      where workspace_id = old.workspace_id and role = 'owner' and user_id <> old.user_id
    ) then
      raise exception 'A workspace must keep at least one owner.' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists workspace_members_guard on public.workspace_members;
create trigger workspace_members_guard
  before insert or update or delete on public.workspace_members
  for each row execute function app_private.guard_member();

create or replace function app_private.guard_workspace()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null
     and new.archived_at is distinct from old.archived_at
     and not app_private.has_role(old.id, 'owner') then
    raise exception 'Only an owner can archive or restore a workspace.' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists workspaces_guard on public.workspaces;
create trigger workspaces_guard before update on public.workspaces
  for each row execute function app_private.guard_workspace();

-- Rows saved without a workspace go to their author's personal one. This also
-- keeps the previous version of the app working after the migration.
create or replace function app_private.fill_workspace()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.workspace_id is null then
    new.workspace_id := app_private.provision_account(new.user_id);
  end if;
  return new;
end;
$$;

-- Taking a record out of a workspace needs the same rights as deleting it.
create or replace function app_private.guard_record()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then return new; end if;
  if new.user_id <> old.user_id then
    raise exception 'The author of a record cannot be changed.' using errcode = '42501';
  end if;
  if new.workspace_id is distinct from old.workspace_id
     and old.user_id <> auth.uid()
     and not app_private.has_role(old.workspace_id, 'admin') then
    raise exception 'Only its author or an administrator can move this to another workspace.' using errcode = '42501';
  end if;
  return new;
end;
$$;

-- ── Existing data ────────────────────────────────────────────
-- Every existing account gets a personal workspace. The app has always greeted
-- its owner as "X", so keep that until a name is chosen in Settings.
do $$
declare u record;
begin
  for u in select id from auth.users loop
    perform app_private.provision_account(u.id);
    update public.profiles set display_name = 'X' where id = u.id and display_name is null;
  end loop;
end;
$$;

-- Do not let the backfill disturb updated_at.
do $$
begin
  if exists (select 1 from pg_trigger where tgname = 'tasks_set_updated_at' and tgrelid = 'public.tasks'::regclass) then
    alter table public.tasks disable trigger tasks_set_updated_at;
  end if;
  if exists (select 1 from pg_trigger where tgname = 'goals_set_updated_at' and tgrelid = 'public.goals'::regclass) then
    alter table public.goals disable trigger goals_set_updated_at;
  end if;
end;
$$;

-- One UPDATE per table on purpose: touching a row twice in a transaction makes
-- Postgres re-check its foreign keys, and old rows may hold orphaned goal ids.
update public.tasks t set
  workspace_id = w.id,
  area_id = (select a.id from public.areas a where a.workspace_id = w.id and a.legacy_key = t.area)
from public.workspaces w
where t.workspace_id is null and w.created_by = t.user_id and w.is_default;

update public.goals g set
  workspace_id = w.id,
  area_id = (select a.id from public.areas a where a.workspace_id = w.id and a.legacy_key = g.area)
from public.workspaces w
where g.workspace_id is null and w.created_by = g.user_id and w.is_default;

do $$
begin
  if exists (select 1 from pg_trigger where tgname = 'tasks_set_updated_at' and tgrelid = 'public.tasks'::regclass) then
    alter table public.tasks enable trigger tasks_set_updated_at;
  end if;
  if exists (select 1 from pg_trigger where tgname = 'goals_set_updated_at' and tgrelid = 'public.goals'::regclass) then
    alter table public.goals enable trigger goals_set_updated_at;
  end if;
end;
$$;

-- Fails, and rolls everything back, if any record was left without a workspace.
alter table public.tasks alter column workspace_id set not null;
alter table public.goals alter column workspace_id set not null;

-- ── Same-workspace integrity ─────────────────────────────────
-- Composite keys make it impossible to link to another workspace's area, goal
-- or member. The goal link is NOT VALID because old rows may hold orphaned ids.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'goals_id_workspace_key') then
    alter table public.goals add constraint goals_id_workspace_key unique (id, workspace_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tasks_area_same_workspace') then
    alter table public.tasks add constraint tasks_area_same_workspace
      foreign key (area_id, workspace_id) references public.areas (id, workspace_id) on delete set null (area_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'goals_area_same_workspace') then
    alter table public.goals add constraint goals_area_same_workspace
      foreign key (area_id, workspace_id) references public.areas (id, workspace_id) on delete set null (area_id);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tasks_goal_same_workspace') then
    alter table public.tasks add constraint tasks_goal_same_workspace
      foreign key (goal_id, workspace_id) references public.goals (id, workspace_id) on delete set null (goal_id) not valid;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tasks_assignee_is_member') then
    alter table public.tasks add constraint tasks_assignee_is_member
      foreign key (workspace_id, assignee_id) references public.workspace_members (workspace_id, user_id)
      on delete set null (assignee_id);
  end if;
end;
$$;

create index if not exists tasks_workspace_status_idx on public.tasks (workspace_id, status);
create index if not exists tasks_assignee_idx on public.tasks (workspace_id, assignee_id) where assignee_id is not null;
create index if not exists tasks_area_idx on public.tasks (area_id) where area_id is not null;
create index if not exists goals_workspace_status_idx on public.goals (workspace_id, status);
create index if not exists goals_area_idx on public.goals (area_id) where area_id is not null;

drop trigger if exists tasks_fill_workspace on public.tasks;
create trigger tasks_fill_workspace before insert on public.tasks
  for each row execute function app_private.fill_workspace();
drop trigger if exists goals_fill_workspace on public.goals;
create trigger goals_fill_workspace before insert on public.goals
  for each row execute function app_private.fill_workspace();

drop trigger if exists tasks_guard on public.tasks;
create trigger tasks_guard before update on public.tasks
  for each row execute function app_private.guard_record();
drop trigger if exists goals_guard on public.goals;
create trigger goals_guard before update on public.goals
  for each row execute function app_private.guard_record();

create or replace function public.set_lifeos_updated_at()
returns trigger language plpgsql set search_path = public
as $$ begin new.updated_at = now(); return new; end; $$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_lifeos_updated_at();
drop trigger if exists workspaces_set_updated_at on public.workspaces;
create trigger workspaces_set_updated_at before update on public.workspaces
  for each row execute function public.set_lifeos_updated_at();
drop trigger if exists areas_set_updated_at on public.areas;
create trigger areas_set_updated_at before update on public.areas
  for each row execute function public.set_lifeos_updated_at();

-- ── API functions ────────────────────────────────────────────
create or replace function public.ensure_my_account()
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  return app_private.provision_account(auth.uid());
end;
$$;

create or replace function public.create_workspace(p_name text, p_kind text, p_color text default 'blue')
returns uuid language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  return app_private.new_workspace(auth.uid(), p_name, p_kind, p_color, false);
end;
$$;

create or replace function public.add_workspace_member(p_workspace uuid, p_email text, p_role text)
returns void language plpgsql security definer set search_path = ''
as $$
declare v_user uuid;
begin
  if not app_private.has_role(p_workspace, 'admin')
     or (p_role = 'owner' and not app_private.has_role(p_workspace, 'owner')) then
    raise exception 'You do not have permission to add this member.' using errcode = '42501';
  end if;

  select id into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'No account uses that email. Create the account in Supabase first.' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.workspace_members where workspace_id = p_workspace and user_id = v_user) then
    raise exception 'That person is already a member.' using errcode = '23505';
  end if;

  insert into public.workspace_members (workspace_id, user_id, role) values (p_workspace, v_user, p_role);
  perform app_private.provision_account(v_user);
end;
$$;

-- ── Privileges ───────────────────────────────────────────────
revoke all on all functions in schema app_private from public;
grant execute on function
  app_private.role_rank(text), app_private.my_workspace_ids(text),
  app_private.has_role(uuid, text), app_private.my_co_member_ids()
to authenticated;

revoke all on function public.ensure_my_account(), public.create_workspace(text, text, text),
  public.add_workspace_member(uuid, text, text) from public, anon;
grant execute on function public.ensure_my_account(), public.create_workspace(text, text, text),
  public.add_workspace_member(uuid, text, text) to authenticated;

revoke all on public.profiles, public.workspaces, public.workspace_members, public.areas,
  public.tasks, public.goals, public.gym_sessions from anon, authenticated;
grant select, insert, update, delete on public.tasks, public.goals, public.gym_sessions to authenticated;

-- Column grants keep ids, kind, creator and workspace out of reach of updates.
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.workspaces to authenticated;
grant update (name, color, currency, timezone, archived_at) on public.workspaces to authenticated;
grant select, delete on public.workspace_members to authenticated;
grant update (role) on public.workspace_members to authenticated;
grant select on public.areas to authenticated;
grant insert (id, workspace_id, name, description, sort_order) on public.areas to authenticated;
grant update (name, description, sort_order, archived_at) on public.areas to authenticated;

-- ── Row Level Security ───────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.workspaces enable row level security;
alter table public.workspace_members enable row level security;
alter table public.areas enable row level security;

drop policy if exists "profiles: read self and co-members" on public.profiles;
create policy "profiles: read self and co-members" on public.profiles for select to authenticated
  using (id = (select auth.uid()) or id in (select app_private.my_co_member_ids()));
drop policy if exists "profiles: update self" on public.profiles;
create policy "profiles: update self" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

drop policy if exists "workspaces: members read" on public.workspaces;
create policy "workspaces: members read" on public.workspaces for select to authenticated
  using (id in (select app_private.my_workspace_ids('viewer')));
drop policy if exists "workspaces: admins update" on public.workspaces;
create policy "workspaces: admins update" on public.workspaces for update to authenticated
  using (id in (select app_private.my_workspace_ids('admin')))
  with check (id in (select app_private.my_workspace_ids('admin')));

drop policy if exists "members: members read" on public.workspace_members;
create policy "members: members read" on public.workspace_members for select to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('viewer')));
drop policy if exists "members: admins change roles" on public.workspace_members;
create policy "members: admins change roles" on public.workspace_members for update to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('owner'))
    or (role <> 'owner' and workspace_id in (select app_private.my_workspace_ids('admin'))))
  with check (workspace_id in (select app_private.my_workspace_ids('owner'))
    or (role <> 'owner' and workspace_id in (select app_private.my_workspace_ids('admin'))));
drop policy if exists "members: admins remove, anyone leaves" on public.workspace_members;
create policy "members: admins remove, anyone leaves" on public.workspace_members for delete to authenticated
  using (user_id = (select auth.uid())
    or workspace_id in (select app_private.my_workspace_ids('owner'))
    or (role <> 'owner' and workspace_id in (select app_private.my_workspace_ids('admin'))));

drop policy if exists "areas: members read" on public.areas;
create policy "areas: members read" on public.areas for select to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('viewer')));
drop policy if exists "areas: admins insert" on public.areas;
create policy "areas: admins insert" on public.areas for insert to authenticated
  with check (workspace_id in (select app_private.my_workspace_ids('admin')));
drop policy if exists "areas: admins update" on public.areas;
create policy "areas: admins update" on public.areas for update to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('admin')))
  with check (workspace_id in (select app_private.my_workspace_ids('admin')));

-- The old "own rows only" policies must go: policies are OR-ed together, so
-- someone removed from a business workspace would keep access to its records.
do $$
declare t text;
begin
  foreach t in array array['tasks', 'goals'] loop
    execute format('drop policy if exists %I on public.%I', t || ': own rows only', t);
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

commit;
