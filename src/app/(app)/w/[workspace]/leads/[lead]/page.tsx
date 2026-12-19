'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import { EmailLog } from '@/components/leads/EmailLog';
import { ChoiceField, LinkField, NotesField, TextField } from '@/components/projects/Fields';
import { BackLink, DeleteRecord, Missing, NameField } from '@/components/projects/RecordPage';
import { Confirm } from '@/components/ui/Confirm';
import { Page } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { localDate } from '@/lib/dates';
import { CONFIDENCE_LABEL, nextToEmail, PRIORITY_LABEL, STAGE_LABEL, WEBSITE_LABEL, type Lead } from '@/lib/leads';
import { hasRole, type Workspace } from '@/lib/workspaces';
import { editLead, removeLead, winLead } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function LeadRoute() {
  const workspace = useCurrentWorkspace()!;
  const { lead: id } = useParams<{ lead: string }>();
  const lead = useStore((s) => s.directory.leads.find((l) => l.id === id && l.workspaceId === workspace.id));
  const list = useWorkspaceHref()(workspace, '/leads');
  if (!lead) return <Missing noun="lead" href={list} />;
  return <LeadPage key={lead.id} lead={lead} workspace={workspace} list={list} />;
}

function LeadPage({ lead, workspace, list }: { lead: Lead; workspace: Workspace; list: string }) {
  const router = useRouter();
  const href = useWorkspaceHref();
  const role = useRole(workspace.id);
  const userId = useStore((s) => s.userId);
  const canEdit = hasRole(role, 'member');
  const canRemove = canEdit && !lead.optedOutOn && (lead.userId === userId || hasRole(role, 'admin'));
  const leads = useStore((s) => s.directory.leads).filter((l) => l.workspaceId === workspace.id);
  const history = useStore((s) => s.directory.outreach).filter((o) => o.leadId === lead.id).sort((a, b) => a.sentOn.localeCompare(b.sentOn));
  const [busy, setBusy] = useState(false);
  const [optingOut, setOptingOut] = useState(false);
  const next = nextToEmail(leads, lead.id);
  const edit = (patch: Partial<Lead>) => editLead(lead.id, patch);
  const used = (key: 'source' | 'industry') =>
    [...new Set(leads.map((l) => l[key]).filter((v): v is string => Boolean(v)))].sort();

  return (
    <Page wide>
      <div className="flex items-center justify-between gap-4">
        <BackLink href={list} label="Leads" />
        {next && (
          <Link href={`${list}/${next.id}`} className="min-w-0 truncate text-xs font-medium text-ink-tertiary hover:text-ink-primary">
            Next: {next.name}
          </Link>
        )}
      </div>
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <NameField label="Lead name" name={lead.name} disabled={!canEdit} onChange={(name) => edit({ name })} />
          <p className="text-sm text-ink-tertiary">{[lead.industry, lead.location].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex gap-2">
          {lead.phone && !lead.optedOutOn && <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`} className="btn btn-quiet">Call</a>}
          {lead.clientId ? (
            <Link href={href(workspace, `/clients/${lead.clientId}`)} className="btn btn-quiet">Open client</Link>
          ) : (
            canEdit && !lead.optedOutOn && (
              <button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  const id = await winLead(lead);
                  setBusy(false);
                  if (id) router.push(href(workspace, `/clients/${id}`));
                }}
                className="btn btn-quiet"
              >
                Make a client
              </button>
            )
          )}
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <EmailLog lead={lead} history={history} canEdit={canEdit} />
          <section className="card space-y-4 p-4">
            <h2 className="section-title">What to offer</h2>
            <NotesField label="Offer" rows={3} value={lead.offer} disabled={!canEdit} onChange={(offer) => edit({ offer })} />
            <NotesField label="Pitch" rows={3} value={lead.pitch} disabled={!canEdit} onChange={(pitch) => edit({ pitch })} />
            <TextField label="Services" value={lead.services} disabled={!canEdit} onChange={(services) => edit({ services })} />
          </section>
          <section className="card p-4">
            <NotesField label="Notes" rows={10} value={lead.notes} disabled={!canEdit} onChange={(notes) => edit({ notes })} />
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card space-y-4 p-4">
            <h2 className="section-title">Where it stands</h2>
            <ChoiceField label="Stage" options={STAGE_LABEL} value={lead.stage} disabled={!canEdit} onChange={(stage) => stage && edit({ stage })} />
            <TextField label="Next follow-up" type="date" value={lead.nextFollowUp} disabled={!canEdit} onChange={(nextFollowUp) => edit({ nextFollowUp })} />
            <ChoiceField label="Priority" empty="Not set" options={PRIORITY_LABEL} value={lead.priority} disabled={!canEdit} onChange={(priority) => edit({ priority })} />
            <NotesField label="Latest response" rows={2} value={lead.latestResponse} disabled={!canEdit} onChange={(latestResponse) => edit({ latestResponse })} />
          </section>
          <section className="card space-y-4 p-4">
            <h2 className="section-title">Contact</h2>
            <TextField label="Contact person" value={lead.contactPerson} disabled={!canEdit} onChange={(contactPerson) => edit({ contactPerson })} />
            <TextField label="Email" type="email" value={lead.email} disabled={!canEdit} onChange={(email) => edit({ email: email?.trim() || undefined })} />
            <ChoiceField label="Is the email right?" empty="Not checked" options={CONFIDENCE_LABEL} value={lead.emailConfidence} disabled={!canEdit} onChange={(emailConfidence) => edit({ emailConfidence })} />
            <TextField label="Phone" type="tel" value={lead.phone} disabled={!canEdit} onChange={(phone) => edit({ phone })} />
            <LinkField label="Website" value={lead.website} disabled={!canEdit} onChange={(website) => edit({ website })} />
            <ChoiceField label="State of the website" empty="Not set" options={WEBSITE_LABEL} value={lead.websiteStatus} disabled={!canEdit} onChange={(websiteStatus) => edit({ websiteStatus })} />
            <TextField label="Social media" value={lead.socials} disabled={!canEdit} onChange={(socials) => edit({ socials })} />
            <TextField label="Location" value={lead.location} disabled={!canEdit} onChange={(location) => edit({ location })} />
            <TextField label="Industry" suggestions={used('industry')} value={lead.industry} disabled={!canEdit} onChange={(industry) => edit({ industry })} />
            <TextField label="Where you found them" suggestions={used('source')} value={lead.source} disabled={!canEdit} onChange={(source) => edit({ source })} />
          </section>
          {canEdit &&
            (lead.optedOutOn ? (
              <button onClick={() => edit({ optedOutOn: undefined })} className="btn btn-ghost">They did not opt out, unblock</button>
            ) : optingOut ? (
              <Confirm
                message="Stop contacting them? Emails are blocked and the lead is closed. It stays here, so you do not write to them again by accident."
                action="Stop contacting"
                onCancel={() => setOptingOut(false)}
                onConfirm={() => {
                  setOptingOut(false);
                  edit({ optedOutOn: localDate(), stage: 'not_interested', nextFollowUp: undefined });
                }}
              />
            ) : (
              <button onClick={() => setOptingOut(true)} className="btn btn-quiet">They asked not to be contacted</button>
            ))}
          {canRemove && (
            <DeleteRecord
              noun="lead"
              keeps="Emails you sent stay counted."
              onDelete={async () => {
                if (await removeLead(lead.id)) router.push(list);
              }}
            />
          )}
        </aside>
      </div>
    </Page>
  );
}
