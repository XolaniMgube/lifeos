'use client';

import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { useParams } from 'next/navigation';
import { localDate, localDayOf } from '@/lib/dates';
import { isMine } from '@/lib/tasks';
import { findWorkspace, hasRole, roleIn, sortWorkspaces, workspaceKey, type Role, type Workspace } from '@/lib/workspaces';
import { useStore } from '@/store/useStore';

const noSubscription = () => () => {};

/** False while rendering on the server and during hydration, then true. */
export function useMounted() {
  return useSyncExternalStore(noSubscription, () => true, () => false);
}

/** Active workspaces in display order. */
export function useWorkspaces(): Workspace[] {
  const all = useStore((s) => s.directory.workspaces);
  return useMemo(() => sortWorkspaces(all.filter((w) => !w.archivedAt)), [all]);
}

/** The workspace named in the URL, if any. */
export function useCurrentWorkspace(): Workspace | undefined {
  const { workspace } = useParams<{ workspace?: string }>();
  return findWorkspace(workspace, useWorkspaces());
}

/** Builds links such as /w/lumina-cube/tasks. */
export function useWorkspaceHref() {
  const workspaces = useWorkspaces();
  return useCallback(
    (workspace: Workspace, path = '') => `/w/${workspaceKey(workspace, workspaces)}${path}`,
    [workspaces]
  );
}

export function useRole(workspaceId: string | undefined): Role | undefined {
  const members = useStore((s) => s.directory.members);
  const userId = useStore((s) => s.userId);
  return workspaceId ? roleIn(members, workspaceId, userId) : undefined;
}

/** Workspaces where the user may create and edit work. */
export function useWritableWorkspaces(): Workspace[] {
  const workspaces = useWorkspaces();
  const members = useStore((s) => s.directory.members);
  const userId = useStore((s) => s.userId);
  return useMemo(
    () => workspaces.filter((w) => hasRole(roleIn(members, w.id, userId), 'member')),
    [workspaces, members, userId]
  );
}

/** My own meetings and blocked time, in one workspace or in all active ones. */
export function useMyEvents(workspaceId: string | null = null) {
  const events = useStore((s) => s.directory.events);
  const userId = useStore((s) => s.userId);
  const workspaces = useWorkspaces();
  return useMemo(() => {
    const shown = new Set(workspaces.filter((w) => !workspaceId || w.id === workspaceId).map((w) => w.id));
    return events.filter((e) => e.userId === userId && shown.has(e.workspaceId));
  }, [events, userId, workspaces, workspaceId]);
}

/** Live numbers for the sidebar: my day, and all open work per workspace. */
export function useOpenCounts() {
  const tasks = useStore((s) => s.tasks.tasks);
  const userId = useStore((s) => s.userId);
  const workspaces = useWorkspaces();
  return useMemo(() => {
    const today = localDate();
    const perWorkspace = new Map(workspaces.map((w) => [w.id, { open: 0, overdue: 0 }]));
    let due = 0;
    let doneToday = 0;
    for (const t of tasks) {
      const count = perWorkspace.get(t.workspaceId);
      if (!count) continue;
      const mine = isMine(t, userId);
      if (t.status === 'done' && mine && t.completedAt && localDayOf(t.completedAt) === today) doneToday++;
      if (t.status !== 'open') continue;
      count.open++;
      if (t.dueDate && t.dueDate < today) count.overdue++;
      if (t.dueDate && t.dueDate <= today && mine) due++;
    }
    return { due, doneToday, perWorkspace };
  }, [tasks, userId, workspaces]);
}
