-- ============================================================
-- LifeOS: meetings and blocked time
--
-- Additive only: one new table, and a key on tasks that the new table needs.
-- No existing row changes. Runs in one transaction. Re-running it is safe.
-- ============================================================

begin;

-- Target for a same-workspace foreign key. `id` is already unique.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_id_workspace_key') then
    alter table public.tasks add constraint tasks_id_workspace_key unique (id, workspace_id);
  end if;
end;
$$;

-- Days and times are the local ones the person typed, like due dates on tasks.
create table if not exists public.events (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  user_id      uuid not null references auth.users (id),
  kind         text not null check (kind in ('meeting', 'focus')),
  title        text not null check (char_length(btrim(title)) between 1 and 200),
  event_date   date not null,
  starts_at    time not null,
  ends_at      time not null,
  -- The task this time is blocked for.
  task_id      text,
  place        text,
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint events_end_after_start check (ends_at > starts_at),
  -- When the task moves to another workspace, its blocked time goes along.
  constraint events_task_same_workspace foreign key (task_id, workspace_id)
    references public.tasks (id, workspace_id) on update cascade on delete set null (task_id)
);
create index if not exists events_day_idx on public.events (workspace_id, event_date);
create index if not exists events_task_idx on public.events (task_id) where task_id is not null;

drop trigger if exists events_set_updated_at on public.events;
create trigger events_set_updated_at before update on public.events
  for each row execute function public.set_lifeos_updated_at();

alter table public.events enable row level security;
revoke all on public.events from anon, authenticated;
grant select, insert, delete on public.events to authenticated;
grant update (workspace_id, kind, title, event_date, starts_at, ends_at, task_id, place, notes) on public.events to authenticated;

drop policy if exists "events: members read" on public.events;
drop policy if exists "events: members insert" on public.events;
drop policy if exists "events: author or admin update" on public.events;
drop policy if exists "events: author or admin delete" on public.events;
create policy "events: members read" on public.events for select to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('viewer')));
create policy "events: members insert" on public.events for insert to authenticated
  with check (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member')));
-- Somebody's day is theirs to arrange, so only they or an administrator change it.
create policy "events: author or admin update" on public.events for update to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('admin'))
    or (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member'))))
  with check (workspace_id in (select app_private.my_workspace_ids('admin'))
    or (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member'))));
create policy "events: author or admin delete" on public.events for delete to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('admin'))
    or (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member'))));

commit;

-- The Data API caches the list of tables; ask it to look again.
notify pgrst, 'reload schema';
