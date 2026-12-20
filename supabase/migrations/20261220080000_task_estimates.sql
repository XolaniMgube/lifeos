-- ============================================================
-- LifeOS: time estimates on tasks
--
-- Additive only: one new optional column. No existing row changes.
-- Re-running it is safe.
-- ============================================================

begin;

alter table public.tasks add column if not exists estimate_minutes integer
  check (estimate_minutes between 1 and 6000);

commit;

-- The Data API caches the list of columns; ask it to look again.
notify pgrst, 'reload schema';
