'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ProjectList } from '@/components/projects/ProjectList';
import { AddRecord } from '@/components/projects/RecordPage';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { groupProjects, owesMoney } from '@/lib/projects';
import { hasRole } from '@/lib/workspaces';
import { createProject } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function ProjectsPage() {
  const router = useRouter();
  const workspace = useCurrentWorkspace()!;
  const canEdit = hasRole(useRole(workspace.id), 'member');
  const href = useWorkspaceHref();
  const allProjects = useStore((s) => s.directory.projects);
  const clients = useStore((s) => s.directory.clients);
  const [query, setQuery] = useState('');
  const [owingOnly, setOwingOnly] = useState(false);

  const mine = allProjects.filter((p) => p.workspaceId === workspace.id);
  const owing = workspace.hasClients ? mine.filter(owesMoney).length : 0;
  const q = query.trim().toLowerCase();
  const clientName = (id?: string) => clients.find((c) => c.id === id)?.name ?? '';
  const groups = groupProjects(
    mine.filter(
      (p) =>
        (!q || `${p.name} ${clientName(p.clientId)} ${p.nextAction ?? ''}`.toLowerCase().includes(q)) &&
        (!owingOnly || owesMoney(p))
    )
  );

  return (
    <Page wide>
      <PageHeader title="Projects" subtitle={`What ${workspace.name} is building, and what happens next`} />
      {mine.length > 0 && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-60">
            <span className="sr-only">Search projects</span>
            <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
            <input type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className="field !pl-9" />
          </label>
          {(owing > 0 || owingOnly) && (
            <button aria-pressed={owingOnly} onClick={() => setOwingOnly(!owingOnly)} className="chip !h-11 md:!h-9">
              Money owed <span className="tabular-nums">{owing}</span>
            </button>
          )}
        </div>
      )}
      {canEdit && (
        <AddRecord
          label="Add a project"
          onAdd={async (name) => {
            const id = await createProject({ name, workspaceId: workspace.id });
            if (id) router.push(href(workspace, `/projects/${id}`));
          }}
        />
      )}
      {groups.length === 0 ? (
        <div className="card">
          <Empty title={mine.length ? 'No projects match.' : 'No projects yet.'} />
        </div>
      ) : (
        <div className="space-y-6">
          {groups.map((group) => (
            <section key={group.key}>
              <h2 className="section-title mb-2 flex items-baseline gap-2 px-1">
                {group.label}
                <span className="count">{group.projects.length}</span>
              </h2>
              <div className="card overflow-hidden">
                <ProjectList projects={group.projects} workspace={workspace} label={group.label} />
              </div>
            </section>
          ))}
        </div>
      )}
    </Page>
  );
}
