-- ============================================================
-- LifeOS: routines
--
-- Additive only: two new tables, and a key on goals that a link needs. No
-- existing row changes. Runs in one transaction. Re-running it is safe.
--
-- Routines belong to a person, like training sessions, and not to a workspace:
-- nobody else can ever read them.
-- ============================================================

begin;

-- Target for a link to one's own goal. `id` is already unique.
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'goals_id_user_key') then
    alter table public.goals add constraint goals_id_user_key unique (id, user_id);
  end if;
end;
$$;

create table if not exists public.routines (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id),
  name           text not null check (char_length(btrim(name)) between 1 and 100),
  part           text not null default 'morning' check (part in ('morning', 'day', 'evening')),
  -- Monday is 1. Ignored when times_per_week is set.
  days           smallint[] not null default '{1,2,3,4,5,6,7}'
                   check (cardinality(days) between 1 and 7 and days <@ '{1,2,3,4,5,6,7}'::smallint[]),
  -- Any days, this many times from Monday to Sunday.
  times_per_week smallint check (times_per_week between 1 and 7),
  goal_id        text,
  paused_at      timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint routines_id_user_key unique (id, user_id),
  constraint routines_own_goal foreign key (goal_id, user_id)
    references public.goals (id, user_id) on delete set null (goal_id)
);
create index if not exists routines_user_idx on public.routines (user_id);
create index if not exists routines_goal_idx on public.routines (goal_id) where goal_id is not null;

drop trigger if exists routines_set_updated_at on public.routines;
create trigger routines_set_updated_at before update on public.routines
  for each row execute function public.set_lifeos_updated_at();

-- One row per day it was done. A day that was missed has no row.
create table if not exists public.routine_checks (
  routine_id uuid not null,
  user_id    uuid not null,
  done_on    date not null,
  primary key (routine_id, done_on),
  constraint routine_checks_own_routine foreign key (routine_id, user_id)
    references public.routines (id, user_id) on delete cascade
);
create index if not exists routine_checks_user_idx on public.routine_checks (user_id, done_on);

alter table public.routines enable row level security;
alter table public.routine_checks enable row level security;
revoke all on public.routines, public.routine_checks from anon, authenticated;
grant select, insert, delete on public.routines, public.routine_checks to authenticated;
grant update (name, part, days, times_per_week, goal_id, paused_at) on public.routines to authenticated;

drop policy if exists "routines: own rows only" on public.routines;
create policy "routines: own rows only" on public.routines for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "routine checks: own rows only" on public.routine_checks;
create policy "routine checks: own rows only" on public.routine_checks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

commit;

-- The Data API caches the list of tables; ask it to look again.
notify pgrst, 'reload schema';
