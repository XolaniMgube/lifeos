'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { PaymentPanel, type PaymentDraft } from '@/components/money/PaymentPanel';
import { ChoiceField, LinkField, MoneyField, NotesField, TextField } from '@/components/projects/Fields';
import { BackLink, DeleteRecord, Missing, NameField } from '@/components/projects/RecordPage';
import { InlineAdd } from '@/components/tasks/InlineAdd';
import { TaskSection } from '@/components/tasks/TaskSection';
import { Page } from '@/components/ui/Page';
import { useCurrentWorkspace, useRole, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { formatDay } from '@/lib/dates';
import { balanceOf, formatMoney } from '@/lib/money';
import { PAYMENT_LABEL, STATUS_LABEL, type Project } from '@/lib/projects';
import { compareTasks } from '@/lib/tasks';
import { hasRole, type Workspace } from '@/lib/workspaces';
import { createTask, editProject, removeProject } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function ProjectRoute() {
  const workspace = useCurrentWorkspace()!;
  const { project: id } = useParams<{ project: string }>();
  const project = useStore((s) => s.directory.projects.find((p) => p.id === id && p.workspaceId === workspace.id));
  const list = useWorkspaceHref()(workspace, '/projects');
  if (!project) return <Missing noun="project" href={list} />;
  return <ProjectPage key={project.id} project={project} workspace={workspace} list={list} />;
}

function ProjectPage({ project, workspace, list }: { project: Project; workspace: Workspace; list: string }) {
  const router = useRouter();
  const href = useWorkspaceHref();
  const role = useRole(workspace.id);
  const userId = useStore((s) => s.userId);
  const canEdit = hasRole(role, 'member');
  const canRemove = canEdit && (project.userId === userId || hasRole(role, 'admin'));
  const tasks = useStore((s) => s.tasks.tasks).filter((t) => t.projectId === project.id);
  const clients = useStore((s) => s.directory.clients).filter((c) => c.workspaceId === workspace.id);
  const projects = useStore((s) => s.directory.projects).filter((p) => p.workspaceId === workspace.id);
  const client = clients.find((c) => c.id === project.clientId);
  const open = tasks.filter((t) => t.status === 'open').sort(compareTasks);
  const done = tasks
    .filter((t) => t.status === 'done')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  const edit = (patch: Partial<Project>) => editProject(project.id, patch);
  const used = (key: 'type' | 'bookedUnder' | 'stack') =>
    [...new Set(projects.map((p) => p[key]).filter((v): v is string => Boolean(v)))].sort();

  return (
    <Page wide>
      <BackLink href={list} label="Projects" />
      <header className="mb-5">
        <NameField label="Project name" name={project.name} disabled={!canEdit} onChange={(name) => edit({ name })} />
        <p className="text-sm text-ink-tertiary">
          {STATUS_LABEL[project.status]}
          {workspace.hasClients && client && (
            <>
              {' for '}
              <Link href={href(workspace, `/clients/${client.id}`)} className="font-medium text-ink-secondary underline-offset-2 hover:underline">{client.name}</Link>
            </>
          )}
        </p>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-5">
          <NextAction project={project} canEdit={canEdit} />
          <TaskSection title="Open tasks" tasks={open} hideProject limit={200} empty="No open tasks." />
          {canEdit && (
            <div className="card overflow-hidden">
              <InlineAdd defaults={{ workspaceId: workspace.id, projectId: project.id }} placeholder="Add a task to this project" />
            </div>
          )}
          <section className="card p-4">
            <NotesField label="Notes" rows={6} disabled={!canEdit} value={project.notes} onChange={(notes) => edit({ notes })} />
          </section>
          <TaskSection title="Done" tasks={done} hideProject limit={5} />
        </div>

        <aside className="space-y-5">
          <section className="card space-y-4 p-4">
            <h2 className="section-title">Details</h2>
            <ChoiceField label="Status" options={STATUS_LABEL} value={project.status} disabled={!canEdit} onChange={(status) => status && edit({ status })} />
            {workspace.hasClients && (
              <ChoiceField
                label="Client"
                empty="None"
                options={Object.fromEntries(clients.map((c) => [c.id, c.name])) as Record<string, string>}
                value={project.clientId}
                disabled={!canEdit}
                onChange={(clientId) => edit({ clientId })}
              />
            )}
            <TextField label="Type" suggestions={used('type')} value={project.type} disabled={!canEdit} onChange={(type) => edit({ type })} />
            <div className="grid grid-cols-2 gap-3">
              <TextField label="Started" type="date" value={project.startedOn} disabled={!canEdit} onChange={(startedOn) => edit({ startedOn })} />
              <TextField label="Delivered" type="date" value={project.deliveredOn} disabled={!canEdit} onChange={(deliveredOn) => edit({ deliveredOn })} />
            </div>
          </section>

          {workspace.hasClients && (
            <section className="card space-y-4 p-4">
              <h2 className="section-title">Money</h2>
              <ChoiceField label="Payment" empty="Not set" options={PAYMENT_LABEL} value={project.paymentStatus} disabled={!canEdit} onChange={(paymentStatus) => edit({ paymentStatus })} />
              <div className="grid grid-cols-2 gap-3">
                <MoneyField label="Quoted (R)" value={project.quoted} disabled={!canEdit} onChange={(quoted) => edit({ quoted })} />
                <MoneyField label="Referral cut (R)" value={project.referralCut} disabled={!canEdit} onChange={(referralCut) => edit({ referralCut })} />
              </div>
              <TextField label="Booked under" suggestions={used('bookedUnder')} value={project.bookedUnder} disabled={!canEdit} onChange={(bookedUnder) => edit({ bookedUnder })} />
              {workspace.canSeeMoney && <Payments project={project} workspace={workspace} />}
            </section>
          )}

          <section className="card space-y-4 p-4">
            <h2 className="section-title">Links and tools</h2>
            <LinkField label="Live website" value={project.liveUrl} disabled={!canEdit} onChange={(liveUrl) => edit({ liveUrl })} />
            <LinkField label="Code" value={project.repoUrl} disabled={!canEdit} onChange={(repoUrl) => edit({ repoUrl })} />
            <TextField label="Built with" suggestions={used('stack')} value={project.stack} disabled={!canEdit} onChange={(stack) => edit({ stack })} />
          </section>

          {canRemove && (
            <DeleteRecord
              noun="project"
              keeps="Its tasks and payments are kept."
              onDelete={async () => {
                if (await removeProject(project.id)) router.push(list);
              }}
            />
          )}
        </aside>
      </div>
    </Page>
  );
}

/** What has come in for this project. Owner and administrators only. */
function Payments({ project, workspace }: { project: Project; workspace: Workspace }) {
  const payments = useStore((s) => s.directory.payments)
    .filter((p) => p.projectId === project.id)
    .sort((a, b) => (b.receivedOn ?? '').localeCompare(a.receivedOn ?? ''));
  const [open, setOpen] = useState<PaymentDraft | null>(null);
  const { received, owed } = balanceOf(project, payments);
  const money = (amount: number) => formatMoney(amount, workspace.currency);

  return (
    <div className="border-t border-line/60 pt-4">
      <dl className="space-y-1 text-ui">
        <div className="flex justify-between gap-3">
          <dt className="text-ink-tertiary">Received</dt>
          <dd className="tabular-nums">{money(received)}</dd>
        </div>
        {!!owed && (
          <div className="flex justify-between gap-3">
            <dt className="text-ink-tertiary">Still owed</dt>
            <dd className="font-medium tabular-nums text-warn">{money(owed)}</dd>
          </div>
        )}
      </dl>
      {payments.length > 0 && (
        <ul aria-label="Payments" className="-mx-2 mt-2">
          {payments.map((p) => (
            <li key={p.id}>
              <button onClick={() => setOpen(p)} className="flex min-h-11 w-full items-center justify-between gap-3 rounded-control px-2 text-left text-ui transition-colors hover:bg-bg-inset/60 md:min-h-9">
                <span className="min-w-0 truncate text-ink-secondary">
                  {p.receivedOn ? formatDay(p.receivedOn, { day: 'numeric', month: 'short', year: 'numeric' }) : 'No date'}
                </span>
                <span className="tabular-nums">{money(p.amount)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <button onClick={() => setOpen({ projectId: project.id, amount: owed || undefined, reference: project.name })} className="btn btn-quiet mt-3 w-full">Record a payment</button>
      {open && <PaymentPanel payment={open} workspace={workspace} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** One line answering "what now?", which can become a dated task. */
function NextAction({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const text = project.nextAction?.trim();

  async function toTask() {
    if (!text || busy) return;
    setBusy(true);
    if (await createTask({ title: text, workspaceId: project.workspaceId, projectId: project.id })) {
      editProject(project.id, { nextAction: undefined });
    }
    setBusy(false);
  }

  return (
    <section className="card p-4">
      <label htmlFor={id} className="section-title mb-2 block">Next action</label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          disabled={!canEdit}
          placeholder="What has to happen next?"
          value={project.nextAction ?? ''}
          onChange={(e) => editProject(project.id, { nextAction: e.target.value || undefined })}
          className="field min-w-0 flex-1 basis-60"
        />
        {canEdit && text && <button onClick={() => void toTask()} disabled={busy} className="btn btn-quiet">Make it a task</button>}
      </div>
    </section>
  );
}
