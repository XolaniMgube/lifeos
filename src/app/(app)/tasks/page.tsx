'use client';

import { useMemo } from 'react';
import { InlineAdd } from '@/components/tasks/InlineAdd';
import { TaskBrowser, type TaskFilter } from '@/components/tasks/TaskBrowser';
import { Page, PageHeader } from '@/components/ui/Page';
import { useWorkspaces, useWritableWorkspaces } from '@/hooks/useWorkspaces';
import { isMine } from '@/lib/tasks';
import { useStore } from '@/store/useStore';

export default function AllTasksPage() {
  const all = useStore((s) => s.tasks.tasks);
  const userId = useStore((s) => s.userId);
  const workspaces = useWorkspaces();
  const home = useWritableWorkspaces()[0];

  const tasks = useMemo(() => {
    const active = new Set(workspaces.map((w) => w.id));
    return all.filter((t) => active.has(t.workspaceId) && isMine(t, userId));
  }, [all, workspaces, userId]);

  const filters = useMemo<TaskFilter[]>(
    () => [
      {
        label: 'Workspace',
        allLabel: 'All workspaces',
        options: workspaces.map((w) => ({ value: w.id, label: w.name })),
        matches: (t, v) => t.workspaceId === v,
      },
    ],
    [workspaces]
  );

  return (
    <Page wide>
      <PageHeader title="All my tasks" subtitle="Everything assigned to you or added by you, in every workspace." />
      <TaskBrowser
        tasks={tasks}
        filters={filters}
        showWorkspace
        add={home && <InlineAdd defaults={{ workspaceId: home.id }} placeholder={`Add a task to ${home.name}`} />}
      />
    </Page>
  );
}
