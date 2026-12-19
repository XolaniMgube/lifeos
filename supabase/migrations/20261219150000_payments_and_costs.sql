-- ============================================================
-- LifeOS: payments received and running costs
--
-- Additive only: two new tables. No existing table or row changes.
-- Both are readable by a workspace's owner and administrators only, unlike
-- projects, which every member can read.
-- Runs in one transaction. Re-running it is safe.
-- ============================================================

begin;

-- One row per deposit. Anything not known yet stays empty, so it can be chased.
create table if not exists public.payments (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null references public.workspaces (id),
  user_id        uuid not null references auth.users (id),
  project_id     uuid,
  reference      text check (char_length(reference) <= 200),
  amount         numeric(12, 2) not null check (amount > 0),
  received_on    date,
  paid_into      text check (paid_into in ('business', 'personal', 'cash')),
  tax_treatment  text check (tax_treatment in ('company', 'personal', 'undeclared', 'loan', 'review')),
  invoice_issued boolean not null default false,
  proof_on_file  boolean not null default false,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  -- Deleting a project keeps the record of what it earned.
  constraint payments_project_same_workspace
    foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete set null (project_id)
);
create index if not exists payments_workspace_idx on public.payments (workspace_id, received_on);
create index if not exists payments_project_idx on public.payments (project_id) where project_id is not null;

create table if not exists public.running_costs (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  user_id      uuid not null references auth.users (id),
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  category     text,
  billing      text not null default 'monthly' check (billing in ('monthly', 'annual', 'usage', 'free')),
  -- Per year when billing is 'annual', otherwise per month.
  amount       numeric(12, 2) not null default 0 check (amount >= 0),
  notes        text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create unique index if not exists running_costs_unique_name on public.running_costs (workspace_id, lower(btrim(name)));

-- ── Access: owner and administrators only ────────────────────
do $$
declare t text;
begin
  foreach t in array array['payments', 'running_costs'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_set_updated_at', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.set_lifeos_updated_at()',
      t || '_set_updated_at', t);

    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, delete on public.%I to authenticated', t);

    execute format('drop policy if exists %I on public.%I', t || ': admins read', t);
    execute format('drop policy if exists %I on public.%I', t || ': admins insert', t);
    execute format('drop policy if exists %I on public.%I', t || ': admins update', t);
    execute format('drop policy if exists %I on public.%I', t || ': admins delete', t);
    execute format($p$create policy %I on public.%I for select to authenticated
      using (workspace_id in (select app_private.my_workspace_ids('admin')))$p$, t || ': admins read', t);
    execute format($p$create policy %I on public.%I for insert to authenticated
      with check (user_id = (select auth.uid())
        and workspace_id in (select app_private.my_workspace_ids('admin')))$p$, t || ': admins insert', t);
    execute format($p$create policy %I on public.%I for update to authenticated
      using (workspace_id in (select app_private.my_workspace_ids('admin')))
      with check (workspace_id in (select app_private.my_workspace_ids('admin')))$p$, t || ': admins update', t);
    execute format($p$create policy %I on public.%I for delete to authenticated
      using (workspace_id in (select app_private.my_workspace_ids('admin')))$p$, t || ': admins delete', t);
  end loop;
end;
$$;

-- Column grants keep id, author and workspace out of reach of updates.
grant update (project_id, reference, amount, received_on, paid_into, tax_treatment, invoice_issued, proof_on_file, notes)
  on public.payments to authenticated;
grant update (name, category, billing, amount, notes) on public.running_costs to authenticated;

commit;

-- The Data API caches the list of tables; ask it to look again.
notify pgrst, 'reload schema';
