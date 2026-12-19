'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Page, PageHeader } from '@/components/ui/Page';
import { ColorPicker } from '@/components/workspace/ColorPicker';
import { useCurrentWorkspace, useRole } from '@/hooks/useWorkspaces';
import { hasRole, personName, type Member, type Role, type Workspace } from '@/lib/workspaces';
import { addMember, changeRole, editWorkspace, removeMember } from '@/store/actions';
import { useStore } from '@/store/useStore';

const ROLE_HELP: Record<Role, string> = {
  owner: 'Full control, including archiving and other owners',
  admin: 'Manages members, departments and all work',
  member: 'Creates and edits work',
  viewer: 'Can look, not change',
};

export default function WorkspaceSettingsPage() {
  const workspace = useCurrentWorkspace()!;
  const role = useRole(workspace.id);
  const canManage = hasRole(role, 'admin');

  return (
    <Page>
      <PageHeader title="Settings" subtitle={workspace.name} />
      <div className="space-y-5">
        <Details workspace={workspace} canManage={canManage} />
        {workspace.kind === 'personal' ? (
          <section className="card flex gap-3 p-5">
            <Icon name="lock" className="mt-0.5 text-ink-tertiary" />
            <div>
              <h2 className="section-title">Private to you</h2>
              <p className="mt-1 text-sm text-ink-tertiary">
                Personal workspaces cannot have other members. The database enforces this, not just the app.
              </p>
            </div>
          </section>
        ) : (
          <Members workspace={workspace} myRole={role} />
        )}
        {!workspace.isDefault && role === 'owner' && <Archive workspace={workspace} />}
      </div>
    </Page>
  );
}

function Details({ workspace, canManage }: { workspace: Workspace; canManage: boolean }) {
  const [name, setName] = useState(workspace.name);
  const dirty = name.trim() && name.trim() !== workspace.name;
  return (
    <section className="card space-y-5 p-5">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (dirty) void editWorkspace(workspace.id, { name: name.trim() });
        }}
      >
        <label htmlFor="ws-name" className="label">Name</label>
        <div className="flex gap-2">
          <input id="ws-name" maxLength={80} disabled={!canManage} value={name} onChange={(e) => setName(e.target.value)} className="field" />
          {dirty && <button type="submit" className="btn btn-primary">Save</button>}
        </div>
      </form>
      <ColorPicker value={workspace.color} disabled={!canManage} onChange={(color) => void editWorkspace(workspace.id, { color })} />
      <ClientsSwitch workspace={workspace} disabled={!canManage} />
      {workspace.hasClients && <EmailTarget workspace={workspace} disabled={!canManage} />}
    </section>
  );
}

function ClientsSwitch({ workspace, disabled }: { workspace: Workspace; disabled: boolean }) {
  // Flips at once; falls back to the saved value if saving fails.
  const [saving, setSaving] = useState<boolean | null>(null);
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        checked={saving ?? workspace.hasClients}
        disabled={disabled}
        onChange={async (e) => {
          const hasClients = e.target.checked;
          setSaving(hasClients);
          await editWorkspace(workspace.id, { hasClients });
          setSaving(null);
        }}
        className="mt-0.5 h-5 w-5 shrink-0 accent-accent"
      />
      <span>
        <span className="block text-sm font-medium">This workspace has clients</span>
        <span className="block text-xs text-ink-tertiary">Adds Clients, Leads and Money pages, and quotes and payment status to projects. Turning it off hides them; nothing is deleted.</span>
      </span>
    </label>
  );
}

function EmailTarget({ workspace, disabled }: { workspace: Workspace; disabled: boolean }) {
  const saved = workspace.outreachTarget ? String(workspace.outreachTarget) : '';
  const [draft, setDraft] = useState(saved);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void editWorkspace(workspace.id, { outreachTarget: draft ? Number(draft) : undefined });
      }}
    >
      <label htmlFor="ws-target" className="label">Emails to send each weekday</label>
      <div className="flex gap-2">
        <input
          id="ws-target" type="number" min={1} max={1000} placeholder="No target" disabled={disabled}
          value={draft} onChange={(e) => setDraft(e.target.value)} className="field !w-32"
        />
        {draft !== saved && <button type="submit" className="btn btn-primary">Save</button>}
      </div>
      <p className="mt-1 text-xs text-ink-tertiary">First emails and follow-ups both count. Leave it empty for no target.</p>
    </form>
  );
}

function Members({ workspace, myRole }: { workspace: Workspace; myRole: Role | undefined }) {
  const router = useRouter();
  const userId = useStore((s) => s.userId);
  const profiles = useStore((s) => s.directory.profiles);
  const allMembers = useStore((s) => s.directory.members);
  const members = allMembers.filter((m) => m.workspaceId === workspace.id);
  const owners = members.filter((m) => m.role === 'owner').length;
  const canManage = hasRole(myRole, 'admin');
  const grantable: Role[] = myRole === 'owner' ? ['owner', 'admin', 'member', 'viewer'] : ['admin', 'member', 'viewer'];
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('member');
  const [removing, setRemoving] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    if (!email.trim() || busy) return;
    setBusy(true);
    if (await addMember(workspace.id, email.trim(), role)) setEmail('');
    setBusy(false);
  }

  async function remove(member: Member) {
    const leaving = member.userId === userId;
    if ((await removeMember(workspace.id, member.userId)) && leaving) router.push('/');
    setRemoving(null);
  }

  return (
    <section className="card p-5">
      <h2 className="section-title">Members</h2>
      <p className="mt-1 text-sm text-ink-tertiary">Members see this workspace only, never your personal one.</p>
      <ul className="mt-4 divide-y divide-line/60">
        {members.map((member) => {
          const profile = profiles.find((p) => p.id === member.userId);
          const isMe = member.userId === userId;
          const isLastOwner = member.role === 'owner' && owners === 1;
          const mayChange = canManage && !isLastOwner && (member.role !== 'owner' || myRole === 'owner');
          return (
            <li key={member.userId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{personName(profile)}{isMe && ' (you)'}</span>
                {profile?.displayName && <span className="block truncate text-xs text-ink-tertiary">{profile.email}</span>}
              </span>
              {mayChange ? (
                <select
                  aria-label={`Role for ${personName(profile)}`}
                  value={member.role}
                  onChange={(e) => void changeRole(workspace.id, member.userId, e.target.value as Role)}
                  className="field !w-auto capitalize"
                >
                  {grantable.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              ) : (
                <span className="text-sm capitalize text-ink-tertiary">{member.role}</span>
              )}
              {(mayChange || (isMe && !isLastOwner)) &&
                (removing === member.userId ? (
                  <span className="flex gap-1">
                    <button onClick={() => setRemoving(null)} className="btn btn-ghost">Cancel</button>
                    <button onClick={() => void remove(member)} className="btn btn-danger">{isMe ? 'Confirm leave' : 'Confirm remove'}</button>
                  </span>
                ) : (
                  <button onClick={() => setRemoving(member.userId)} className="btn btn-ghost">{isMe ? 'Leave' : 'Remove'}</button>
                ))}
            </li>
          );
        })}
      </ul>
      {canManage && (
        <form onSubmit={add} className="mt-4 border-t border-line/60 pt-5">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[14rem] flex-1">
              <label htmlFor="member-email" className="label">Add someone by email</label>
              <input id="member-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="field" />
            </div>
            <div>
              <label htmlFor="member-role" className="label">Role</label>
              <select id="member-role" value={role} onChange={(e) => setRole(e.target.value as Role)} className="field capitalize">
                {grantable.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
            <button type="submit" disabled={!email.trim() || busy} className="btn btn-primary">Add member</button>
          </div>
          <p className="mt-2 text-xs text-ink-tertiary">
            {ROLE_HELP[role]}. They need an account first: there is no public signup, so create it in the Supabase dashboard.
          </p>
        </form>
      )}
    </section>
  );
}

function Archive({ workspace }: { workspace: Workspace }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  return (
    <section className="card flex flex-wrap items-center justify-between gap-4 p-5">
      <div>
        <h2 className="section-title">Archive this workspace</h2>
        <p className="mt-1 text-sm text-ink-tertiary">Hides it and its tasks everywhere. Nothing is deleted; restore it from account settings.</p>
      </div>
      {confirming ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirming(false)} className="btn btn-ghost">Cancel</button>
          <button
            onClick={async () => {
              if (await editWorkspace(workspace.id, { archivedAt: new Date().toISOString() })) router.push('/');
            }}
            className="btn btn-danger"
          >
            Confirm archive
          </button>
        </div>
      ) : (
        <button onClick={() => setConfirming(true)} className="btn btn-quiet">Archive</button>
      )}
    </section>
  );
}
