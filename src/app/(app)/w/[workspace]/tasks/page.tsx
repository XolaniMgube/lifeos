'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useMemo } from 'react';
import { InlineAdd } from '@/components/tasks/InlineAdd';
import { parseView, TaskBrowser, type TaskFilter } from '@/components/tasks/TaskBrowser';
import { useAssignable, useProjectOptions } from '@/components/tasks/TaskFields';
import { Page, PageHeader } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole } from '@/hooks/useWorkspaces';
import { areaNoun, hasRole } from '@/lib/workspaces';
import { useStore } from '@/store/useStore';

export default function WorkspaceTasksPage() {
  return (
    <Suspense>
      <WorkspaceTasks />
    </Suspense>
  );
}

function WorkspaceTasks() {
  const workspace = useCurrentWorkspace()!;
  const params = useSearchParams();
  const areaParam = params.get('area') ?? undefined;
  const view = parseView(params.get('view'));
  const all = useStore((s) => s.tasks.tasks);
  const areas = useStore((s) => s.directory.areas);
  const people = useAssignable(workspace.id);
  const projects = useProjectOptions(workspace.id);
  const canEdit = hasRole(useRole(workspace.id), 'member');
  const noun = areaNoun(workspace.kind);

  const tasks = useMemo(() => all.filter((t) => t.workspaceId === workspace.id), [all, workspace.id]);
  const filters = useMemo<TaskFilter[]>(
    () => [
      {
        label: noun.one,
        allLabel: `All ${noun.many.toLowerCase()}`,
        initial: areaParam,
        options: [
          ...areas
            .filter((a) => a.workspaceId === workspace.id && (!a.archivedAt || a.id === areaParam))
            .sort((a, b) => a.sortOrder - b.sortOrder)
            .map((a) => ({ value: a.id, label: a.name })),
          { value: 'none', label: `No ${noun.one.toLowerCase()}` },
        ],
        matches: (t, v) => (v === 'none' ? !t.areaId : t.areaId === v),
      },
      {
        label: 'Project',
        allLabel: 'All projects',
        options: projects.length
          ? [...projects.map((p) => ({ value: p.id, label: p.name })), { value: 'none', label: 'No project' }]
          : [],
        matches: (t, v) => (v === 'none' ? !t.projectId : t.projectId === v),
      },
      {
        label: 'Assignee',
        allLabel: 'Anyone',
        options: people.length
          ? [...people.map((p) => ({ value: p.id, label: p.name })), { value: 'none', label: 'Unassigned' }]
          : [],
        matches: (t, v) => (v === 'none' ? !t.assigneeId : t.assigneeId === v),
      },
    ],
    [areas, projects, people, workspace.id, noun, areaParam]
  );
  const area = areas.find((a) => a.id === areaParam && a.workspaceId === workspace.id && !a.archivedAt);

  return (
    <Page wide>
      <PageHeader title="Tasks" subtitle={`All work in ${workspace.name}`} />
      <TaskBrowser
        // Following another link starts from that link's filter.
        key={`${areaParam} ${view}`}
        initialView={view}
        tasks={tasks}
        filters={filters}
        add={
          canEdit && (
            <InlineAdd
              defaults={{ workspaceId: workspace.id, areaId: area?.id }}
              placeholder={`Add a task to ${area?.name ?? workspace.name}`}
            />
          )
        }
      />
    </Page>
  );
}
