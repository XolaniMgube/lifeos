'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AddRecord } from '@/components/projects/RecordPage';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { RELATIONSHIP_LABEL } from '@/lib/projects';
import { hasRole } from '@/lib/workspaces';
import { createClient } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function ClientsPage() {
  const router = useRouter();
  const workspace = useCurrentWorkspace()!;
  const canEdit = hasRole(useRole(workspace.id), 'member');
  const href = useWorkspaceHref();
  const allClients = useStore((s) => s.directory.clients);
  const projects = useStore((s) => s.directory.projects);
  const [query, setQuery] = useState('');

  const mine = allClients.filter((c) => c.workspaceId === workspace.id);
  const q = query.trim().toLowerCase();
  const shown = mine
    .filter((c) => !q || `${c.name} ${c.contactPerson ?? ''} ${c.email ?? ''} ${c.phone ?? ''} ${c.industry ?? ''}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Page wide>
      <PageHeader title="Clients" subtitle={`Who ${workspace.name} works for, and how to reach them`} />
      {mine.length > 0 && (
        <label className="relative mb-5 block">
          <span className="sr-only">Search clients</span>
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
          <input type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className="field !pl-9" />
        </label>
      )}
      {canEdit && (
        <AddRecord
          label="Add a client"
          onAdd={async (name) => {
            const id = await createClient({ name, workspaceId: workspace.id });
            if (id) router.push(href(workspace, `/clients/${id}`));
          }}
        />
      )}
      <div className="card overflow-hidden">
        {shown.length === 0 ? (
          <Empty title={mine.length ? 'No clients match.' : 'No clients yet.'} />
        ) : (
          <ul aria-label="Clients" className="divide-y divide-line/60">
            {shown.map((client) => {
              const count = projects.filter((p) => p.clientId === client.id).length;
              const reach = [client.contactPerson, client.phone, client.email].filter(Boolean).join(' · ');
              return (
                <li key={client.id}>
                  <Link href={href(workspace, `/clients/${client.id}`)} className="flex min-h-[60px] items-center gap-4 px-4 py-2.5 transition-colors duration-150 hover:bg-bg-raised">
                    <span className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-6">
                      <span className="block min-w-0">
                        <span className="block truncate text-sm font-medium text-ink-primary">{client.name}</span>
                        {client.industry && <span className="block truncate text-xs text-ink-tertiary">{client.industry}</span>}
                      </span>
                      <span className={`mt-0.5 block truncate text-xs lg:mt-0 lg:text-ui ${reach ? 'text-ink-secondary' : 'text-ink-tertiary'}`}>
                        {reach || 'No contact details yet'}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-ink-tertiary lg:w-28">
                      {client.relationship && <span className="block">{RELATIONSHIP_LABEL[client.relationship]}</span>}
                      <span className="block tabular-nums">{count} {count === 1 ? 'project' : 'projects'}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Page>
  );
}
