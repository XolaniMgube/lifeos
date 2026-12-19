'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { NavCount } from '@/components/shell/NavLinks';
import { useWorkspaceHref } from '@/hooks/useWorkspaces';
import { openTasksByProject, owesMoney, PAYMENT_LABEL, STATUS_LABEL, type Project } from '@/lib/projects';
import { compareTasks } from '@/lib/tasks';
import type { Workspace } from '@/lib/workspaces';
import { useStore } from '@/store/useStore';

/** What happens next: what was written down, or else the first open task. */
function useNextSteps(projects: Project[]) {
  const tasks = useStore((s) => s.tasks.tasks);
  return useMemo(() => {
    const open = tasks.filter((t) => t.status === 'open' && t.projectId).sort(compareTasks);
    return new Map(projects.map((p) => [p.id, p.nextAction || open.find((t) => t.projectId === p.id)?.title]));
  }, [tasks, projects]);
}

export function ProjectList({
  projects,
  workspace,
  label,
  compact = false,
}: {
  projects: Project[];
  workspace: Workspace;
  label: string;
  compact?: boolean;
}) {
  const href = useWorkspaceHref();
  const tasks = useStore((s) => s.tasks.tasks);
  const clients = useStore((s) => s.directory.clients);
  const open = useMemo(() => openTasksByProject(tasks), [tasks]);
  const next = useNextSteps(projects);

  return (
    <ul aria-label={label} className="divide-y divide-line/60">
      {projects.map((project) => {
        const client = workspace.hasClients ? clients.find((c) => c.id === project.clientId)?.name : undefined;
        const status = STATUS_LABEL[project.status];
        // A client with the same name as the project adds nothing.
        const about = [status !== label && status, client !== project.name && client].filter(Boolean).join(' · ');
        const nextStep = next.get(project.id);
        return (
          <li key={project.id}>
            <Link
              href={href(workspace, `/projects/${project.id}`)}
              className={`flex items-center gap-4 px-4 py-2.5 transition-colors duration-150 hover:bg-bg-raised ${compact ? '' : 'min-h-[60px]'}`}
            >
              <span className={`min-w-0 flex-1 ${compact ? '' : 'lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-6'}`}>
                <span className="block min-w-0">
                  <span className="block truncate text-sm font-medium text-ink-primary">{project.name}</span>
                  {about && <span className="block truncate text-xs text-ink-tertiary">{about}</span>}
                </span>
                {nextStep && (
                  <span className={`mt-0.5 block truncate text-ink-secondary ${compact ? 'text-xs' : 'text-xs lg:mt-0 lg:text-ui'}`}>
                    <span className="text-ink-tertiary">Next: </span>
                    {nextStep}
                  </span>
                )}
              </span>
              {/* Wide rows keep these slots when empty, so the columns line up. */}
              {!compact && workspace.hasClients && (
                <span className="hidden shrink-0 text-right text-xs font-medium text-warn empty:hidden sm:block lg:w-24 lg:empty:block">
                  {owesMoney(project) && PAYMENT_LABEL[project.paymentStatus!]}
                </span>
              )}
              <span className={`flex shrink-0 justify-end empty:hidden ${compact ? '' : 'lg:w-8 lg:empty:flex'}`}>
                {open.has(project.id) && <NavCount value={open.get(project.id)!} />}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
