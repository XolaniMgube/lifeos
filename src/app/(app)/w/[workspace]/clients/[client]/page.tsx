'use client';

import { useParams, useRouter } from 'next/navigation';
import { ChoiceField, LinkField, NotesField, TextField } from '@/components/projects/Fields';
import { ProjectList } from '@/components/projects/ProjectList';
import { AddRecord, BackLink, DeleteRecord, Missing, NameField } from '@/components/projects/RecordPage';
import { Page } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { localDate } from '@/lib/dates';
import { groupProjects, RELATIONSHIP_LABEL, type Client } from '@/lib/projects';
import { hasRole, type Workspace } from '@/lib/workspaces';
import { createProject, editClient, removeClient } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function ClientRoute() {
  const workspace = useCurrentWorkspace()!;
  const { client: id } = useParams<{ client: string }>();
  const client = useStore((s) => s.directory.clients.find((c) => c.id === id && c.workspaceId === workspace.id));
  const list = useWorkspaceHref()(workspace, '/clients');
  if (!client) return <Missing noun="client" href={list} />;
  return <ClientPage key={client.id} client={client} workspace={workspace} list={list} />;
}

function ClientPage({ client, workspace, list }: { client: Client; workspace: Workspace; list: string }) {
  const router = useRouter();
  const href = useWorkspaceHref();
  const role = useRole(workspace.id);
  const userId = useStore((s) => s.userId);
  const canEdit = hasRole(role, 'member');
  const canRemove = canEdit && (client.userId === userId || hasRole(role, 'admin'));
  const clients = useStore((s) => s.directory.clients).filter((c) => c.workspaceId === workspace.id);
  const projects = groupProjects(useStore((s) => s.directory.projects).filter((p) => p.clientId === client.id)).flatMap((g) => g.projects);
  const edit = (patch: Partial<Client>) => editClient(client.id, patch);
  const used = (key: 'source' | 'industry') =>
    [...new Set(clients.map((c) => c[key]).filter((v): v is string => Boolean(v)))].sort();

  return (
    <Page wide>
      <BackLink href={list} label="Clients" />
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 flex-1 basis-72">
          <NameField label="Client name" name={client.name} disabled={!canEdit} onChange={(name) => edit({ name })} />
          <p className="text-sm text-ink-tertiary">{[client.relationship && RELATIONSHIP_LABEL[client.relationship], client.industry, client.location].filter(Boolean).join(' · ')}</p>
        </div>
        <div className="flex gap-2">
          {client.phone && <a href={`tel:${client.phone.replace(/[^\d+]/g, '')}`} className="btn btn-quiet">Call</a>}
          {client.email && <a href={`mailto:${encodeURIComponent(client.email).replace('%40', '@')}`} className="btn btn-quiet">Email</a>}
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <section className="card overflow-hidden">
            <h2 className="section-title px-4 pb-2.5 pt-3.5">
              Projects {projects.length > 0 && <span className="count ml-1">{projects.length}</span>}
            </h2>
            <div className="border-t border-line/60">
              {projects.length ? (
                <ProjectList projects={projects} workspace={workspace} label="Projects" />
              ) : (
                <p className="px-4 py-3 text-ui text-ink-tertiary">No projects for this client yet.</p>
              )}
            </div>
          </section>
          {canEdit && (
            <AddRecord
              label="Add a project for this client"
              onAdd={async (name) => {
                const id = await createProject({ name, workspaceId: workspace.id, clientId: client.id });
                if (id) router.push(href(workspace, `/projects/${id}`));
              }}
            />
          )}
          <section className="card p-4">
            <NotesField label="Notes" rows={6} disabled={!canEdit} value={client.notes} onChange={(notes) => edit({ notes })} />
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card space-y-4 p-4">
            <h2 className="section-title">Contact</h2>
            <TextField label="Contact person" value={client.contactPerson} disabled={!canEdit} onChange={(contactPerson) => edit({ contactPerson })} />
            <TextField label="Phone" type="tel" value={client.phone} disabled={!canEdit} onChange={(phone) => edit({ phone })} />
            <TextField label="Email" type="email" value={client.email} disabled={!canEdit} onChange={(email) => edit({ email })} />
            <LinkField label="Website" value={client.website} disabled={!canEdit} onChange={(website) => edit({ website })} />
            <TextField label="Location" value={client.location} disabled={!canEdit} onChange={(location) => edit({ location })} />
          </section>
          <section className="card space-y-4 p-4">
            <h2 className="section-title">Relationship</h2>
            <ChoiceField label="Where it stands" empty="Not set" options={RELATIONSHIP_LABEL} value={client.relationship} disabled={!canEdit} onChange={(relationship) => edit({ relationship })} />
            <div className="flex items-end gap-2">
              <div className="min-w-0 flex-1">
                <TextField label="Last contact" type="date" value={client.lastContact} disabled={!canEdit} onChange={(lastContact) => edit({ lastContact })} />
              </div>
              {canEdit && client.lastContact !== localDate() && (
                <button onClick={() => edit({ lastContact: localDate() })} className="btn btn-quiet">Today</button>
              )}
            </div>
            <TextField label="How you got them" suggestions={used('source')} value={client.source} disabled={!canEdit} onChange={(source) => edit({ source })} />
            <TextField label="Industry" suggestions={used('industry')} value={client.industry} disabled={!canEdit} onChange={(industry) => edit({ industry })} />
          </section>
          {canRemove && (
            <DeleteRecord
              noun="client"
              keeps="Its projects are kept."
              onDelete={async () => {
                if (await removeClient(client.id)) router.push(list);
              }}
            />
          )}
        </aside>
      </div>
    </Page>
  );
}
