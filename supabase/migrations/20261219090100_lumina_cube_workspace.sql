-- ============================================================
-- LifeOS: create the Lumina Cube Consulting workspace
--
-- Runs only when there is exactly one account, so the owner is unambiguous.
-- Otherwise it does nothing: create the workspace in the app instead
-- (workspace switcher → New workspace → Business).
-- ============================================================

do $$
declare v_owner uuid;
begin
  if (select count(*) from auth.users) <> 1 then
    raise notice 'Skipped: expected exactly one account. Create Lumina Cube from the app.';
    return;
  end if;
  select id into v_owner from auth.users;
  if exists (select 1 from public.workspaces where created_by = v_owner and slug = 'lumina-cube') then
    return;
  end if;
  perform app_private.new_workspace(v_owner, 'Lumina Cube', 'business', 'blue', false);
end;
$$;
