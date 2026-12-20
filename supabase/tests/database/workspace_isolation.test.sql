-- Authorization tests for workspaces. Run with: npm run test:db
-- Everything happens in a transaction that is rolled back.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

-- ── Fixtures ─────────────────────────────────────────────────
insert into auth.users (id, instance_id, aud, role, email)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', email
from (values
  ('10000000-0000-0000-0000-000000000001'::uuid, 'tap-owner@example.test'),
  ('10000000-0000-0000-0000-000000000002'::uuid, 'tap-member@example.test'),
  ('10000000-0000-0000-0000-000000000003'::uuid, 'tap-viewer@example.test'),
  ('10000000-0000-0000-0000-000000000004'::uuid, 'tap-outsider@example.test'),
  ('10000000-0000-0000-0000-000000000005'::uuid, 'tap-admin@example.test')
) as u (id, email);

create or replace function pg_temp.login(n integer) returns void language plpgsql as $$
begin
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claims',
    json_build_object('sub', '10000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated')::text, true);
end $$;
create or replace function pg_temp.logout() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
create temp table ids (k text primary key, v uuid);
grant all on ids to authenticated, anon;
create or replace function pg_temp.id(p_k text) returns uuid language sql as $$ select v from ids where k = p_k $$;

select pg_temp.login(1);
insert into ids select 'personal', ensure_my_account();
insert into ids select 'biz', create_workspace('Tap Business', 'business', 'blue');
select is((select ensure_my_account()), pg_temp.id('personal'), 'provisioning is idempotent');
select is((select count(*)::int from areas where workspace_id = pg_temp.id('personal')), 12, 'personal workspace gets life areas');
select is((select count(*)::int from areas where workspace_id = pg_temp.id('biz')), 8, 'business workspace gets departments');

select add_workspace_member(pg_temp.id('biz'), 'TAP-member@example.test ', 'member');
select add_workspace_member(pg_temp.id('biz'), 'tap-viewer@example.test', 'viewer');
select add_workspace_member(pg_temp.id('biz'), 'tap-admin@example.test', 'admin');

insert into goals (id, user_id, title, created_at, workspace_id) values
  ('tap-g-personal', '10000000-0000-0000-0000-000000000001', 'Private goal', now()::text, pg_temp.id('personal')),
  ('tap-g-biz', '10000000-0000-0000-0000-000000000001', 'Business goal', now()::text, pg_temp.id('biz'));
insert into tasks (id, user_id, title, created_at, workspace_id) values
  ('tap-personal', '10000000-0000-0000-0000-000000000001', 'Private', now()::text, pg_temp.id('personal')),
  ('tap-biz', '10000000-0000-0000-0000-000000000001', 'Business', now()::text, pg_temp.id('biz'));
insert into gym_sessions (id, user_id, cycle_number, day_number, date)
  values ('tap-gym', '10000000-0000-0000-0000-000000000001', 1, 1, now()::text);
insert into tasks (id, user_id, title, created_at)
  values ('tap-old-client', '10000000-0000-0000-0000-000000000001', 'Saved by the old app', now()::text);
select is((select workspace_id from tasks where id = 'tap-old-client'), pg_temp.id('personal'),
  'a task saved without a workspace lands in the personal workspace');
select is((select count(*)::int from tasks where id like 'tap-%'), 3, 'owner sees personal and business tasks once each');
insert into ids select 'personal_area', id from areas where workspace_id = pg_temp.id('personal') limit 1;
insert into ids select 'biz_area', id from areas where workspace_id = pg_temp.id('biz') limit 1;

insert into clients (id, user_id, workspace_id, name) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 'Tap Client'),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', pg_temp.id('personal'), 'Private Client');
insert into projects (id, user_id, workspace_id, client_id, name) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), '20000000-0000-0000-0000-000000000001', 'Tap Project'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', pg_temp.id('personal'), null, 'Private Project');
update tasks set project_id = '30000000-0000-0000-0000-000000000001' where id = 'tap-biz';
insert into payments (id, user_id, workspace_id, project_id, amount) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), '30000000-0000-0000-0000-000000000001', 100),
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', pg_temp.id('personal'), null, 200);
insert into running_costs (user_id, workspace_id, name, amount)
  values ('10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 'Tap Hosting', 10);
insert into leads (id, user_id, workspace_id, name, email) values
  ('50000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 'Tap Lead', 'lead@example.test'),
  ('50000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', pg_temp.id('personal'), 'Private Lead', null);
insert into outreach (user_id, workspace_id, lead_id, business, kind, sent_on)
  values ('10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), '50000000-0000-0000-0000-000000000001', 'Tap Lead', 'first', '2026-01-05');
insert into documents (id, user_id, workspace_id, name, body) values
  ('60000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 'Tap Prices', 'R1'),
  ('60000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', pg_temp.id('personal'), 'Private Diary', 'secret');
insert into events (id, user_id, workspace_id, kind, title, event_date, starts_at, ends_at, task_id) values
  ('70000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 'focus', 'Tap Focus', '2026-04-01', '14:00', '16:00', 'tap-biz'),
  ('70000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', pg_temp.id('personal'), 'meeting', 'Private Visit', '2026-04-01', '09:00', '10:00', null);
insert into routines (id, user_id, name, goal_id) values
  ('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Private habit', 'tap-g-biz');
insert into routine_checks (routine_id, user_id, done_on) values
  ('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '2026-04-01');

-- ── Business member vs. the owner's personal data ────────────
select pg_temp.login(2);
select is((select count(*)::int from tasks where id = 'tap-biz'), 1, 'member sees business task');
select is((select count(*)::int from tasks where id in ('tap-personal', 'tap-old-client')), 0, 'member cannot read personal tasks by id');
select is((select count(*)::int from tasks where workspace_id = pg_temp.id('personal')), 0, 'member cannot read personal tasks by workspace');
select is((select count(*)::int from goals where id = 'tap-g-personal'), 0, 'member cannot read personal goals');
select is((select count(*)::int from gym_sessions where id = 'tap-gym'), 0, 'member cannot read training sessions');
select is((select count(*)::int from areas where workspace_id = pg_temp.id('personal')), 0, 'member cannot read personal areas');
select is((select count(*)::int from workspaces where id = pg_temp.id('personal')), 0, 'member cannot see the personal workspace');
select is((select count(*)::int from workspace_members where workspace_id = pg_temp.id('personal')), 0, 'member cannot see personal membership');
select is_empty($$ update tasks set title = 'hacked' where id = 'tap-personal' returning id $$, 'member cannot update a personal task');
select is_empty($$ delete from tasks where id = 'tap-personal' returning id $$, 'member cannot delete a personal task');
select throws_ok($$ insert into tasks (id, user_id, title, created_at, workspace_id)
  values ('tap-x1', '10000000-0000-0000-0000-000000000002', 'x', now()::text, pg_temp.id('personal')) $$,
  '42501', null, 'member cannot insert into a personal workspace');
select throws_ok($$ insert into tasks (id, user_id, title, created_at)
  values ('tap-x2', '10000000-0000-0000-0000-000000000001', 'x', now()::text) $$,
  '42501', null, 'member cannot create a task as someone else');
select throws_ok($$ insert into tasks (id, user_id, title, created_at, workspace_id, goal_id)
  values ('tap-x3', '10000000-0000-0000-0000-000000000002', 'x', now()::text, pg_temp.id('biz'), 'tap-g-personal') $$,
  '23503', null, 'a business task cannot link to a personal goal');
select throws_ok($$ insert into tasks (id, user_id, title, created_at, workspace_id, area_id)
  values ('tap-x4', '10000000-0000-0000-0000-000000000002', 'x', now()::text, pg_temp.id('biz'), pg_temp.id('personal_area')) $$,
  '23503', null, 'a business task cannot link to a personal area');
select throws_ok($$ insert into tasks (id, user_id, title, created_at, workspace_id, assignee_id)
  values ('tap-x5', '10000000-0000-0000-0000-000000000002', 'x', now()::text, pg_temp.id('biz'), '10000000-0000-0000-0000-000000000004') $$,
  '23503', null, 'a task cannot be assigned to a non-member');

select is((select count(*)::int from clients), 1, 'member sees only the business client');
select is((select count(*)::int from projects), 1, 'member sees only the business project');
select is_empty($$ update projects set name = 'x' where id = '30000000-0000-0000-0000-000000000002' returning id $$, 'member cannot update a personal project');
select throws_ok($$ insert into projects (user_id, workspace_id, name)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('personal'), 'x') $$,
  '42501', null, 'member cannot add a project to a personal workspace');
select throws_ok($$ insert into projects (user_id, workspace_id, name, client_id)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), 'x', '20000000-0000-0000-0000-000000000002') $$,
  '23503', null, 'a business project cannot link to a personal client');
select throws_ok($$ update tasks set project_id = '30000000-0000-0000-0000-000000000002' where id = 'tap-biz' $$,
  '23503', null, 'a business task cannot link to a personal project');

-- ── What a member may and may not do ─────────────────────────
select lives_ok($$ insert into tasks (id, user_id, title, created_at, workspace_id, assignee_id)
  values ('tap-member', '10000000-0000-0000-0000-000000000002', 'Mine', now()::text, pg_temp.id('biz'), '10000000-0000-0000-0000-000000000002') $$,
  'member can create and take a business task');
select isnt_empty($$ update tasks set title = 'Edited' where id = 'tap-biz' returning id $$, 'member can edit a business task');
select isnt_empty($$ update tasks set estimate_minutes = 90 where id = 'tap-biz' returning id $$, 'member can estimate a task');
select throws_ok($$ update tasks set estimate_minutes = 0 where id = 'tap-biz' $$, '23514', null, 'an estimate is more than nothing');
select is_empty($$ delete from tasks where id = 'tap-biz' returning id $$, 'member cannot delete someone else''s task');
select throws_ok($$ update tasks set user_id = '10000000-0000-0000-0000-000000000002' where id = 'tap-biz' $$,
  '42501', null, 'member cannot take over authorship');
select isnt_empty($$ update projects set next_action = 'Call' where id = '30000000-0000-0000-0000-000000000001' returning id $$, 'member can edit a business project');
select is_empty($$ delete from projects where id = '30000000-0000-0000-0000-000000000001' returning id $$, 'member cannot delete someone else''s project');
select is_empty($$ delete from clients where id = '20000000-0000-0000-0000-000000000001' returning id $$, 'member cannot delete someone else''s client');
select throws_ok($$ update projects set workspace_id = pg_temp.id('biz') $$, '42501', null, 'a project cannot change workspace');
select throws_ok($$ update clients set user_id = auth.uid() $$, '42501', null, 'a client''s author cannot change');
select throws_ok($$ update projects set live_url = 'javascript:alert(1)' where id = '30000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'links must be web addresses');
select is_empty($$ update workspaces set has_clients = true where id = pg_temp.id('biz') returning id $$, 'member cannot change the clients setting');
select is((select count(*)::int from payments) + (select count(*)::int from running_costs), 0, 'member cannot see payments or running costs');
select is_empty($$ update payments set amount = 1 returning id $$, 'member cannot change payments');
select is_empty($$ delete from payments returning id $$, 'member cannot delete payments');
select throws_ok($$ insert into payments (user_id, workspace_id, amount)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), 1) $$, '42501', null, 'member cannot record payments');
select throws_ok($$ insert into running_costs (user_id, workspace_id, name)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), 'x') $$, '42501', null, 'member cannot add running costs');
select is((select count(*)::int from leads), 1, 'member sees only the business lead');
select is((select count(*)::int from outreach), 1, 'member sees the emails sent');
select isnt_empty($$ update leads set stage = 'emailed' where id = '50000000-0000-0000-0000-000000000001' returning id $$, 'member can update a lead');
select lives_ok($$ insert into outreach (user_id, workspace_id, lead_id, business, kind, sent_on)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), '50000000-0000-0000-0000-000000000001', 'Tap Lead', 'follow_up', '2026-01-12') $$,
  'member can log an email');
select throws_ok($$ insert into outreach (user_id, workspace_id, lead_id, business, kind, sent_on)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), '50000000-0000-0000-0000-000000000001', 'Tap Lead', 'follow_up', '2026-01-12') $$,
  '23505', null, 'one email per lead per day');
select throws_ok($$ insert into outreach (user_id, workspace_id, lead_id, business, kind, sent_on)
  values ('10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), '50000000-0000-0000-0000-000000000001', 'Tap Lead', 'follow_up', '2026-01-13') $$,
  '42501', null, 'member cannot log an email as someone else');
select throws_ok($$ insert into outreach (user_id, workspace_id, lead_id, business, kind, sent_on)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), '50000000-0000-0000-0000-000000000002', 'x', 'first', '2026-01-13') $$,
  '42501', null, 'member cannot log an email to a lead they cannot see');
select throws_ok($$ update outreach set sent_on = '2026-01-01' $$, '42501', null, 'the email log cannot be rewritten');
select throws_ok($$ update leads set workspace_id = pg_temp.id('biz') $$, '42501', null, 'a lead cannot change workspace');
select throws_ok($$ insert into leads (user_id, workspace_id, name, email)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), 'Copy', 'LEAD@example.test ') $$, '23505', null, 'the same address cannot be added twice');
select is_empty($$ delete from leads where id = '50000000-0000-0000-0000-000000000001' returning id $$, 'member cannot delete someone else''s lead');
select is_empty($$ update workspaces set outreach_target = 5 where id = pg_temp.id('biz') returning id $$, 'member cannot change the email target');
select is((select string_agg(name, ',') from documents), 'Tap Prices', 'member sees only the business document');
select isnt_empty($$ update documents set body = 'R2' returning id $$, 'member can edit a document');
select lives_ok($$ insert into documents (user_id, workspace_id, name)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), 'Member notes') $$, 'member can add a document');
select throws_ok($$ insert into documents (user_id, workspace_id, name)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('personal'), 'x') $$, '42501', null, 'member cannot add a document to a workspace they are not in');
select throws_ok($$ insert into documents (user_id, workspace_id, name)
  values ('10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 'x') $$, '42501', null, 'member cannot add a document as someone else');
select throws_ok($$ insert into documents (user_id, workspace_id, name)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), ' tap prices') $$, '23505', null, 'document names are unique in a workspace');
select throws_ok($$ update documents set workspace_id = pg_temp.id('biz') $$, '42501', null, 'a document cannot change workspace');
select is_empty($$ delete from documents where name = 'Tap Prices' returning id $$, 'member cannot delete someone else''s document');
select isnt_empty($$ delete from documents where name = 'Member notes' returning id $$, 'member can delete their own document');
select is((select string_agg(title, ',') from events), 'Tap Focus', 'member sees only business events');
select lives_ok($$ insert into events (user_id, workspace_id, kind, title, event_date, starts_at, ends_at)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('biz'), 'meeting', 'Member call', '2026-04-02', '09:00', '09:30') $$, 'member can add an event');
select throws_ok($$ insert into events (user_id, workspace_id, kind, title, event_date, starts_at, ends_at)
  values ('10000000-0000-0000-0000-000000000002', pg_temp.id('personal'), 'meeting', 'x', '2026-04-02', '09:00', '09:30') $$, '42501', null, 'member cannot add an event to a workspace they are not in');
select throws_ok($$ insert into events (user_id, workspace_id, kind, title, event_date, starts_at, ends_at)
  values ('10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 'meeting', 'x', '2026-04-02', '09:00', '09:30') $$, '42501', null, 'member cannot add an event as someone else');
select throws_ok($$ update events set ends_at = '08:00' where title = 'Member call' $$, '23514', null, 'an event cannot end before it starts');
select throws_ok($$ update events set task_id = 'tap-personal' where title = 'Member call' $$, '23503', null, 'an event cannot link to a task in another workspace');
select throws_ok($$ update events set workspace_id = pg_temp.id('personal') where title = 'Member call' $$, '42501', null, 'member cannot move an event to a workspace they are not in');
select throws_ok($$ update events set user_id = '10000000-0000-0000-0000-000000000001' $$, '42501', null, 'the author of an event cannot change');
select is_empty($$ update events set title = 'x' where title = 'Tap Focus' returning id $$, 'member cannot change someone else''s event');
select is_empty($$ delete from events where title = 'Tap Focus' returning id $$, 'member cannot delete someone else''s event');
select isnt_empty($$ delete from events where title = 'Member call' returning id $$, 'member can delete their own event');
select is((select count(*)::int from routines) + (select count(*)::int from routine_checks), 0, 'routines stay private, also between members');
select lives_ok($$ insert into routines (id, user_id, name) values ('80000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Walk') $$, 'anyone can keep routines');
select lives_ok($$ insert into routine_checks (routine_id, user_id, done_on) values ('80000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '2026-04-01') $$, 'a day can be ticked');
select throws_ok($$ insert into routine_checks (routine_id, user_id, done_on) values ('80000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', '2026-04-01') $$, '23505', null, 'a day counts once');
select throws_ok($$ insert into routine_checks (routine_id, user_id, done_on) values ('80000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', '2026-04-02') $$, '23503', null, 'nobody can tick someone else''s routine');
select throws_ok($$ insert into routines (user_id, name) values ('10000000-0000-0000-0000-000000000001', 'x') $$, '42501', null, 'nobody can add a routine for someone else');
select throws_ok($$ update routines set goal_id = 'tap-g-biz' $$, '23503', null, 'a routine only links to one''s own goal');
select throws_ok($$ update routines set days = '{0}' $$, '23514', null, 'a routine needs real days');
select throws_ok($$ update routines set days = '{}' $$, '23514', null, 'a routine needs at least one day');
select throws_ok($$ update routines set user_id = '10000000-0000-0000-0000-000000000001' $$, '42501', null, 'a routine cannot change owner');
select isnt_empty($$ delete from routines returning id $$, 'a routine can be deleted');
select is((select count(*)::int from routine_checks), 0, 'its ticked days go with it');
insert into ids select 'member_personal', ensure_my_account();
select throws_ok($$ update tasks set workspace_id = pg_temp.id('member_personal') where id = 'tap-biz' $$,
  '42501', null, 'member cannot move a business task into their own workspace');
select throws_ok($$ insert into areas (workspace_id, name) values (pg_temp.id('biz'), 'Sneaky') $$,
  '42501', null, 'member cannot create departments');
select is_empty($$ update workspaces set name = 'Mine now' where id = pg_temp.id('biz') returning id $$, 'member cannot rename the workspace');
select is_empty($$ update workspace_members set role = 'owner' where user_id = '10000000-0000-0000-0000-000000000002'
  and workspace_id = pg_temp.id('biz') returning role $$, 'member cannot promote themselves');
select throws_ok($$ insert into workspace_members (workspace_id, user_id, role)
  values (pg_temp.id('personal'), '10000000-0000-0000-0000-000000000002', 'owner') $$,
  '42501', null, 'nobody can insert membership directly');
select throws_ok($$ select add_workspace_member(pg_temp.id('personal'), 'tap-member@example.test', 'viewer') $$,
  '42501', null, 'member cannot add themselves to a personal workspace');
select throws_ok($$ select add_workspace_member(pg_temp.id('biz'), 'tap-outsider@example.test', 'viewer') $$,
  '42501', null, 'member cannot add people');

-- ── Viewer ───────────────────────────────────────────────────
select pg_temp.login(3);
select is((select count(*)::int from tasks where id = 'tap-biz'), 1, 'viewer can read business tasks');
select is_empty($$ update tasks set title = 'x' where id = 'tap-biz' returning id $$, 'viewer cannot edit');
select throws_ok($$ insert into tasks (id, user_id, title, created_at, workspace_id)
  values ('tap-x6', '10000000-0000-0000-0000-000000000003', 'x', now()::text, pg_temp.id('biz')) $$,
  '42501', null, 'viewer cannot create');

select is((select count(*)::int from projects), 1, 'viewer can read business projects');
select is_empty($$ update projects set name = 'x' returning id $$, 'viewer cannot edit projects');
select throws_ok($$ insert into clients (user_id, workspace_id, name)
  values ('10000000-0000-0000-0000-000000000003', pg_temp.id('biz'), 'x') $$, '42501', null, 'viewer cannot add clients');
select is((select count(*)::int from payments) + (select count(*)::int from running_costs), 0, 'viewer cannot see payments or running costs');
select is((select count(*)::int from leads), 1, 'viewer can read leads');
select is_empty($$ update leads set name = 'x' returning id $$, 'viewer cannot edit leads');
select throws_ok($$ insert into outreach (user_id, workspace_id, lead_id, business, kind, sent_on)
  values ('10000000-0000-0000-0000-000000000003', pg_temp.id('biz'), '50000000-0000-0000-0000-000000000001', 'x', 'first', '2026-02-02') $$,
  '42501', null, 'viewer cannot log emails');
select is((select count(*)::int from documents), 1, 'viewer can read documents');
select is_empty($$ update documents set body = 'x' returning id $$, 'viewer cannot edit documents');
select is_empty($$ delete from documents returning id $$, 'viewer cannot delete documents');
select is((select count(*)::int from events), 1, 'viewer can read events');
select is_empty($$ update events set title = 'x' returning id $$, 'viewer cannot change events');
select is_empty($$ delete from events returning id $$, 'viewer cannot delete events');

-- ── Administrator ────────────────────────────────────────────
select pg_temp.login(5);
select isnt_empty($$ update workspaces set outreach_target = 5 where id = pg_temp.id('biz') returning id $$, 'admin can set the email target');
select isnt_empty($$ update leads set opted_out_on = '2026-02-01' returning id $$, 'admin can record an opt-out');
select throws_ok($$ insert into outreach (user_id, workspace_id, lead_id, business, kind, sent_on)
  values ('10000000-0000-0000-0000-000000000005', pg_temp.id('biz'), '50000000-0000-0000-0000-000000000001', 'x', 'follow_up', '2026-02-02') $$,
  '42501', null, 'nobody can log an email to someone who opted out');
select is_empty($$ delete from leads returning id $$, 'a lead who opted out cannot be deleted');
select isnt_empty($$ update leads set opted_out_on = null returning id $$, 'an opt-out recorded by mistake can be undone');
select is((select sum(amount) from payments), 100.00, 'admin sees business payments, not personal ones');
select is((select count(*)::int from running_costs), 1, 'admin sees running costs');
select isnt_empty($$ update payments set received_on = '2026-03-01' returning id $$, 'admin can correct a payment');
select isnt_empty($$ update running_costs set amount = 20 returning id $$, 'admin can change a running cost');
select throws_ok($$ update payments set workspace_id = pg_temp.id('biz') $$, '42501', null, 'a payment cannot change workspace');
select throws_ok($$ update running_costs set user_id = auth.uid() $$, '42501', null, 'a running cost''s author cannot change');
select throws_ok($$ update payments set amount = 0 $$, '23514', null, 'a payment must be more than nothing');
select throws_ok($$ update payments set project_id = '30000000-0000-0000-0000-000000000002' $$,
  '23503', null, 'a business payment cannot link to a personal project');
select throws_ok($$ insert into payments (user_id, workspace_id, amount)
  values ('10000000-0000-0000-0000-000000000001', pg_temp.id('biz'), 1) $$, '42501', null, 'admin cannot record a payment as someone else');
select isnt_empty($$ update workspaces set name = 'Renamed' where id = pg_temp.id('biz') returning id $$, 'admin can rename the workspace');
select throws_ok($$ update workspaces set archived_at = now() where id = pg_temp.id('biz') $$, '42501', null, 'admin cannot archive the workspace');
select throws_ok($$ update workspaces set kind = 'personal' where id = pg_temp.id('biz') $$, '42501', null, 'workspace kind cannot be changed');
select throws_ok($$ update workspace_members set role = 'owner' where user_id = '10000000-0000-0000-0000-000000000005' $$,
  '42501', null, 'admin cannot become owner');
select is_empty($$ delete from workspace_members where user_id = '10000000-0000-0000-0000-000000000001'
  and workspace_id = pg_temp.id('biz') returning user_id $$, 'admin cannot remove an owner');
select throws_ok($$ select add_workspace_member(pg_temp.id('biz'), 'tap-outsider@example.test', 'owner') $$,
  '42501', null, 'admin cannot add an owner');

-- ── Outsider and anonymous ───────────────────────────────────
select pg_temp.login(4);
select is((select count(*)::int from tasks where id like 'tap-%'), 0, 'outsider sees no tasks');
select is((select count(*)::int from workspaces where id in (pg_temp.id('biz'), pg_temp.id('personal'))), 0, 'outsider sees no workspaces');
select is((select count(*)::int from profiles where email like 'tap-%' and id <> auth.uid()), 0, 'outsider sees no profiles');
select is((select count(*)::int from clients), 0, 'outsider sees no clients');
select is((select count(*)::int from projects), 0, 'outsider sees no projects');
select is((select count(*)::int from payments) + (select count(*)::int from running_costs), 0, 'outsider sees no payments or running costs');
select is((select count(*)::int from leads) + (select count(*)::int from outreach), 0, 'outsider sees no leads or emails');
select is((select count(*)::int from documents), 0, 'outsider sees no documents');
select is((select count(*)::int from events), 0, 'outsider sees no events');
select pg_temp.logout();
set local role anon;
select throws_ok('select * from public.clients', '42501', null, 'anonymous cannot read clients');
select throws_ok('select * from public.projects', '42501', null, 'anonymous cannot read projects');
select throws_ok('select * from public.leads', '42501', null, 'anonymous cannot read leads');
select throws_ok('select * from public.outreach', '42501', null, 'anonymous cannot read the email log');
select throws_ok('select * from public.documents', '42501', null, 'anonymous cannot read documents');
select throws_ok('select * from public.events', '42501', null, 'anonymous cannot read events');
select throws_ok('select * from public.routines', '42501', null, 'anonymous cannot read routines');
select throws_ok('select * from public.routine_checks', '42501', null, 'anonymous cannot read ticked days');
select throws_ok('select * from public.payments', '42501', null, 'anonymous cannot read payments');
select throws_ok('select * from public.running_costs', '42501', null, 'anonymous cannot read running costs');
select throws_ok('select * from public.tasks', '42501', null, 'anonymous cannot read tasks');
select throws_ok('select * from public.workspaces', '42501', null, 'anonymous cannot read workspaces');
select throws_ok('select * from public.gym_sessions', '42501', null, 'anonymous cannot read training sessions');
select throws_ok('select public.ensure_my_account()', '42501', null, 'anonymous cannot call account functions');

-- ── Owner rules and removal ──────────────────────────────────
select pg_temp.login(1);
update tasks set workspace_id = pg_temp.id('personal'), area_id = null, project_id = null, goal_id = null, assignee_id = null where id = 'tap-biz';
select is((select workspace_id from events where title = 'Tap Focus'), pg_temp.id('personal'), 'blocked time follows its task to another workspace');
update tasks set workspace_id = pg_temp.id('biz') where id = 'tap-biz';
insert into tasks (id, user_id, title, created_at, workspace_id)
  values ('tap-gone', '10000000-0000-0000-0000-000000000001', 'x', now()::text, pg_temp.id('biz'));
update events set task_id = 'tap-gone' where title = 'Tap Focus';
delete from tasks where id = 'tap-gone';
select ok((select task_id is null and workspace_id = pg_temp.id('biz') from events where title = 'Tap Focus'), 'blocked time stays when its task is deleted');
delete from goals where id = 'tap-g-biz';
select ok((select goal_id is null and user_id is not null from routines where name = 'Private habit'), 'a routine stays when its goal is deleted');
select throws_ok($$ select add_workspace_member(pg_temp.id('personal'), 'tap-member@example.test', 'viewer') $$,
  '42501', null, 'even the owner cannot share a personal workspace');
select throws_ok($$ delete from workspace_members where workspace_id = pg_temp.id('biz') and user_id = auth.uid() $$,
  '23514', null, 'the last owner cannot leave');
select throws_ok($$ update workspaces set archived_at = now() where id = pg_temp.id('personal') $$,
  '23514', null, 'the default personal workspace cannot be archived');
select isnt_empty($$ delete from workspace_members where workspace_id = pg_temp.id('biz')
  and user_id = '10000000-0000-0000-0000-000000000002' returning user_id $$, 'owner can remove a member');
select is((select assignee_id from tasks where id = 'tap-member'), null, 'removing a member unassigns their tasks');
select pg_temp.login(2);
select is((select count(*)::int from tasks where id like 'tap-%'), 0, 'a removed member loses access, even to tasks they wrote');

select is((select count(*)::int from clients) + (select count(*)::int from projects), 0, 'a removed member loses clients and projects');
select pg_temp.login(1);
delete from clients where id = '20000000-0000-0000-0000-000000000001';
select is((select client_id from projects where id = '30000000-0000-0000-0000-000000000001'), null, 'deleting a client keeps its projects');
delete from projects where id = '30000000-0000-0000-0000-000000000001';
select is((select project_id from tasks where id = 'tap-biz'), null, 'deleting a project keeps its tasks');
select is((select project_id from payments where id = '40000000-0000-0000-0000-000000000001'), null, 'deleting a project keeps its payments');
delete from leads where id = '50000000-0000-0000-0000-000000000001';
select is((select count(*)::int from outreach where business = 'Tap Lead' and lead_id is null), 2, 'deleting a lead keeps the record of emails sent');

select pg_temp.logout();
select * from finish();
rollback;
