'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { OutreachCard } from '@/components/leads/OutreachCard';
import { PasteLeads } from '@/components/leads/PasteLeads';
import { AddRecord } from '@/components/projects/RecordPage';
import { Icon } from '@/components/ui/Icon';
import { Empty, Page, PageHeader } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { formatDue } from '@/lib/dates';
import { groupLeads, PRIORITY_LABEL, STAGE_LABEL, WEBSITE_LABEL, type Lead } from '@/lib/leads';
import { hasRole } from '@/lib/workspaces';
import { createLead } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function LeadsPage() {
  const router = useRouter();
  const workspace = useCurrentWorkspace()!;
  const canEdit = hasRole(useRole(workspace.id), 'member');
  const href = useWorkspaceHref();
  const mine = useStore((s) => s.directory.leads).filter((l) => l.workspaceId === workspace.id);
  const [query, setQuery] = useState('');
  const [pasting, setPasting] = useState(false);

  const q = query.trim().toLowerCase();
  const groups = groupLeads(
    mine.filter((l) => !q || `${l.name} ${l.contactPerson ?? ''} ${l.email ?? ''} ${l.phone ?? ''} ${l.industry ?? ''} ${l.location ?? ''}`.toLowerCase().includes(q))
  );

  return (
    <Page wide>
      <PageHeader
        title="Leads"
        subtitle={`Businesses ${workspace.name} could work for`}
        actions={canEdit && <button onClick={() => setPasting(true)} className="btn btn-quiet">Paste a list</button>}
      />
      {pasting && <PasteLeads workspace={workspace} onClose={() => setPasting(false)} />}
      <OutreachCard workspace={workspace} full />
      {mine.length > 0 && (
        <label className="relative mb-5 block">
          <span className="sr-only">Search leads</span>
          <Icon name="search" size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
          <input type="search" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} className="field !pl-9" />
        </label>
      )}
      {canEdit && (
        <AddRecord
          label="Add a lead"
          onAdd={async (name) => {
            const id = await createLead({ name, workspaceId: workspace.id });
            if (id) router.push(href(workspace, `/leads/${id}`));
          }}
        />
      )}
      {groups.length === 0 && <div className="card"><Empty title={mine.length ? 'No leads match.' : 'No leads yet.'} /></div>}
      <div className="space-y-5">
        {groups.map((group) => (
          <section key={group.key} className="card overflow-hidden">
            <h2 className="section-title px-4 pb-2.5 pt-3.5">
              {group.label} <span className="count ml-1">{group.leads.length}</span>
            </h2>
            <ul aria-label={group.label} className="divide-y divide-line/60 border-t border-line/60">
              {group.leads.map((lead) => (
                <li key={lead.id}>
                  <LeadRow lead={lead} href={href(workspace, `/leads/${lead.id}`)} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Page>
  );
}

function LeadRow({ lead, href }: { lead: Lead; href: string }) {
  const due = lead.nextFollowUp && !lead.optedOutOn ? formatDue(lead.nextFollowUp) : null;
  const about = [lead.industry, lead.location].filter(Boolean).join(' · ');
  const why = lead.offer ?? (lead.websiteStatus && WEBSITE_LABEL[lead.websiteStatus]);
  return (
    <Link href={href} className="flex min-h-[60px] items-center gap-4 px-4 py-2.5 transition-colors duration-150 hover:bg-bg-raised">
      <span className="min-w-0 flex-1 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:items-center lg:gap-6">
        <span className="block min-w-0">
          <span className="block truncate text-sm font-medium text-ink-primary">{lead.name}</span>
          {about && <span className="block truncate text-xs text-ink-tertiary">{about}</span>}
        </span>
        <span className="mt-0.5 block truncate text-xs text-ink-secondary lg:mt-0 lg:text-ui">
          {lead.email ? why : <span className="text-warn">No email address yet</span>}
        </span>
      </span>
      <span className="shrink-0 text-right text-xs text-ink-tertiary lg:w-28">
        <span className="block">{lead.optedOutOn ? 'Do not contact' : STAGE_LABEL[lead.stage]}</span>
        {due ? (
          <span className={`block ${due.overdue ? 'font-medium text-danger' : ''}`}>{due.label}</span>
        ) : (
          lead.stage === 'new' && lead.priority && (
            <span className={`block ${lead.priority === 'high' ? 'font-medium text-warn' : ''}`}>{PRIORITY_LABEL[lead.priority]} priority</span>
          )
        )}
      </span>
    </Link>
  );
}
