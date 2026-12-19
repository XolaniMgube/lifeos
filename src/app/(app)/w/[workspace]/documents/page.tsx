'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { AddRecord } from '@/components/projects/RecordPage';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { formatDay, localDayOf } from '@/lib/dates';
import { hasRole } from '@/lib/workspaces';
import { saveDocument } from '@/store/actions';
import { useStore } from '@/store/useStore';
import { useUi } from '@/store/useUi';

export default function DocumentsPage() {
  const router = useRouter();
  const workspace = useCurrentWorkspace()!;
  const canEdit = hasRole(useRole(workspace.id), 'member');
  const href = useWorkspaceHref();
  const userId = useStore((s) => s.userId);
  const mine = useStore((s) => s.directory.documents).filter((d) => d.workspaceId === workspace.id);
  const drafts = useUi((s) => s.drafts);
  const setDraft = useUi((s) => s.setDraft);
  const [query, setQuery] = useState('');

  if (!workspace.hasDocuments) {
    return (
      <Page>
        <div className="card"><Empty title="Documents are not set up in the database yet." /></div>
      </Page>
    );
  }

  const q = query.trim().toLowerCase();
  const shown = mine
    .filter((d) => !q || `${d.name} ${d.category ?? ''} ${d.body}`.toLowerCase().includes(q))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <Page wide>
      <PageHeader title="Documents" subtitle={`Price lists, checklists and standards for ${workspace.name}`} />
      {mine.length > 0 && (
        <label className="relative mb-5 block">
          <span className="sr-only">Search documents</span>
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
          <input type="search" placeholder="Search names and text" value={query} onChange={(e) => setQuery(e.target.value)} className="field !pl-9" />
        </label>
      )}
      {canEdit && (
        <AddRecord
          label="Add a document"
          onAdd={async (name) => {
            const doc = await saveDocument({ id: crypto.randomUUID(), workspaceId: workspace.id, userId: userId!, name, body: '' });
            if (!doc) return;
            setDraft(doc.id, doc);
            router.push(href(workspace, `/documents/${doc.id}`));
          }}
        />
      )}
      <div className="card overflow-hidden">
        {shown.length === 0 ? (
          <Empty title={mine.length ? 'No documents match.' : 'No documents yet.'} />
        ) : (
          <ul aria-label="Documents" className="divide-y divide-line/60">
            {shown.map((doc) => (
              <li key={doc.id}>
                <Link href={href(workspace, `/documents/${doc.id}`)} className="flex min-h-[60px] items-center gap-4 px-4 py-2.5 transition-colors duration-150 hover:bg-bg-raised">
                  <Icon name="documents" className="text-ink-tertiary" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink-primary">{doc.name}</span>
                    <span className="block truncate text-xs text-ink-tertiary">{[doc.category, doc.version].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-ink-tertiary">
                    {drafts[doc.id] ? (
                      <span className="font-medium text-warn">Unsaved changes</span>
                    ) : (
                      doc.updatedAt && `Edited ${formatDay(localDayOf(doc.updatedAt), { day: 'numeric', month: 'short', year: 'numeric' })}`
                    )}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}
