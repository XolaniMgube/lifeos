'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { OutreachCard } from '@/components/leads/OutreachCard';
import { ProjectList } from '@/components/projects/ProjectList';
import { CompletedChart } from '@/components/tasks/CompletedChart';
import { InlineAdd } from '@/components/tasks/InlineAdd';
import { TaskSection } from '@/components/tasks/TaskSection';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { Stat } from '@/components/ui/Stat';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { isUnderway } from '@/lib/projects';
import { compareTasks, completedPerDay, summarize } from '@/lib/tasks';
import { areaNoun, hasRole } from '@/lib/workspaces';
import { useStore } from '@/store/useStore';

export default function WorkspaceOverview() {
  const workspace = useCurrentWorkspace()!;
  const all = useStore((s) => s.tasks.tasks);
  const areas = useStore((s) => s.directory.areas);
  const underway = useStore((s) => s.directory.projects)
    .filter((p) => p.workspaceId === workspace.id && isUnderway(p))
    .sort((a, b) => a.name.localeCompare(b.name));
  const members = useStore((s) => s.directory.members);
  const canEdit = hasRole(useRole(workspace.id), 'member');
  const href = useWorkspaceHref()(workspace);
  const noun = areaNoun(workspace.kind);
  const isTeam = members.filter((m) => m.workspaceId === workspace.id).length > 1;

  const { summary, completed } = useMemo(() => {
    const mine = all.filter((t) => t.workspaceId === workspace.id);
    return { summary: summarize(mine), completed: completedPerDay(mine) };
  }, [all, workspace.id]);
  const doneThisWeek = completed.slice(-7).reduce((sum, d) => sum + d.count, 0);
  const attention = [...summary.overdue, ...summary.dueToday].sort(compareTasks);
  const unassigned = isTeam ? summary.open.filter((t) => !t.assigneeId).length : 0;

  // Where the open work sits, busiest first. Bars show the share of all open work.
  const load = areas
    .filter((a) => a.workspaceId === workspace.id)
    .map((area) => ({ area, count: summary.open.filter((t) => t.areaId === area.id).length }))
    .filter((row) => row.count > 0)
    .sort((a, b) => b.count - a.count);
  const unsorted = summary.open.filter((t) => !t.areaId).length;

  return (
    <Page wide>
      <PageHeader title={workspace.name} subtitle={`${workspace.kind === 'personal' ? 'Personal, private to you' : 'Business'}${unassigned ? `, ${unassigned} unassigned` : ''}`} />
      <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-5">
        <Stat label="Open" value={summary.open.length} href={`${href}/tasks`} />
        <Stat label="Overdue" value={summary.overdue.length} href={`${href}/tasks?view=today`} alert />
        <Stat label="Next 7 days" value={summary.thisWeek.length} href={`${href}/tasks?view=upcoming`} />
        <Stat label="Done, last 7 days" value={doneThisWeek} href={`${href}/tasks?view=completed`} />
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <TaskSection
            title="Needs attention"
            tasks={attention}
            action={<Link href={`${href}/tasks`} className="text-xs font-medium text-ink-tertiary hover:text-ink-primary">All tasks</Link>}
            empty="Nothing is overdue or due today."
          />
          {canEdit && (
            <div className="card overflow-hidden">
              <InlineAdd defaults={{ workspaceId: workspace.id }} placeholder={`Add a task to ${workspace.name}`} />
            </div>
          )}
          <TaskSection title="Next 7 days" tasks={summary.thisWeek} />
          <TaskSection title="High priority, no date" tasks={summary.undatedHigh} />
        </div>

        <aside className="space-y-5">
        <OutreachCard workspace={workspace} />
        {underway.length > 0 && (
          <section className="card overflow-hidden">
            <div className="flex items-baseline justify-between px-4 pb-2.5 pt-3.5">
              <h2 className="section-title">Projects underway</h2>
              <Link href={`${href}/projects`} className="text-xs font-medium text-ink-tertiary hover:text-ink-primary">All projects</Link>
            </div>
            <div className="border-t border-line/60">
              <ProjectList projects={underway} workspace={workspace} label="Projects underway" compact />
            </div>
          </section>
        )}
        <section className="card p-4">
          <div className="flex items-baseline justify-between">
            <h2 className="section-title">Open work by {noun.one.toLowerCase()}</h2>
            <Link href={`${href}/areas`} className="text-xs font-medium text-ink-tertiary hover:text-ink-primary">Manage</Link>
          </div>
          {summary.open.length === 0 ? (
            <Empty title="No open work yet." />
          ) : (
            <ul className="mt-2">
              {load.map(({ area, count }) => (
                <LoadRow key={area.id} name={area.name} count={count} of={summary.open.length} href={`${href}/tasks?area=${area.id}`} />
              ))}
              {unsorted > 0 && <LoadRow name={`No ${noun.one.toLowerCase()}`} count={unsorted} of={summary.open.length} href={`${href}/tasks?area=none`} />}
            </ul>
          )}
        </section>
        <CompletedChart days={completed} />
        </aside>
      </div>
    </Page>
  );
}

function LoadRow({ name, count, of, href }: { name: string; count: number; of: number; href: string }) {
  return (
    <li>
      <Link href={href} className="-mx-2 block rounded-control px-2 py-1.5 transition-colors hover:bg-bg-inset/60">
        <span className="flex items-baseline justify-between gap-3 text-ui">
          <span className="truncate text-ink-secondary">{name}</span>
          <span className="tabular-nums text-ink-primary">{count}</span>
        </span>
        <span className="mt-1.5 block h-1 rounded-full bg-accent/15" aria-hidden="true">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${(count / of) * 100}%` }} />
        </span>
      </Link>
    </li>
  );
}
