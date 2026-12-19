-- ============================================================
-- LifeOS: documents
--
-- Additive only: one new table. No existing row changes.
-- Runs in one transaction. Re-running it is safe.
-- ============================================================

begin;

create table if not exists public.documents (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id),
  user_id      uuid not null references auth.users (id),
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  category     text,
  version      text,
  -- When someone last checked that the content is still right.
  reviewed_on  date,
  -- Markdown text.
  body         text not null default '' check (char_length(body) <= 200000),
  created_at   timestamptz not null default now(),
  -- Also used to refuse a save that would overwrite a newer one.
  updated_at   timestamptz not null default now()
);
create unique index if not exists documents_unique_name on public.documents (workspace_id, lower(btrim(name)));

drop trigger if exists documents_set_updated_at on public.documents;
create trigger documents_set_updated_at before update on public.documents
  for each row execute function public.set_lifeos_updated_at();

alter table public.documents enable row level security;
revoke all on public.documents from anon, authenticated;
grant select, insert, delete on public.documents to authenticated;
grant update (name, category, version, reviewed_on, body) on public.documents to authenticated;

drop policy if exists "documents: members read" on public.documents;
drop policy if exists "documents: members insert" on public.documents;
drop policy if exists "documents: members update" on public.documents;
drop policy if exists "documents: author or admin delete" on public.documents;
create policy "documents: members read" on public.documents for select to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('viewer')));
create policy "documents: members insert" on public.documents for insert to authenticated
  with check (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member')));
create policy "documents: members update" on public.documents for update to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('member')))
  with check (workspace_id in (select app_private.my_workspace_ids('member')));
create policy "documents: author or admin delete" on public.documents for delete to authenticated
  using (workspace_id in (select app_private.my_workspace_ids('admin'))
    or (user_id = (select auth.uid()) and workspace_id in (select app_private.my_workspace_ids('member'))));

commit;

-- The Data API caches the list of tables; ask it to look again.
notify pgrst, 'reload schema';
