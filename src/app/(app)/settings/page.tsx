'use client';

import { useState } from 'react';
import { useSignOut } from '@/components/shell/AccountMenu';
import { Page, PageHeader } from '@/components/ui/Page';
import { WorkspaceLabel } from '@/components/workspace/WorkspaceMark';
import { roleIn } from '@/lib/workspaces';
import { editDisplayName, editWorkspace } from '@/store/actions';
import { useStore } from '@/store/useStore';

export default function AccountSettingsPage() {
  const userId = useStore((s) => s.userId);
  const email = useStore((s) => s.userEmail);
  const { profiles, workspaces, members } = useStore((s) => s.directory);
  const theme = useStore((s) => s.theme);
  const toggleTheme = useStore((s) => s.toggleTheme);
  const signOut = useSignOut();
  const saved = profiles.find((p) => p.id === userId)?.displayName ?? '';
  const [name, setName] = useState(saved);
  const archived = workspaces.filter((w) => w.archivedAt);

  return (
    <Page>
      <PageHeader title="Account settings" subtitle={email} />
      <div className="space-y-5">
        <section className="card space-y-5 p-5">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void editDisplayName(name.trim());
            }}
          >
            <label htmlFor="display-name" className="label">Your name, as shown to you and workspace members</label>
            <div className="flex gap-2">
              <input id="display-name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} className="field" />
              {name.trim() !== saved && <button type="submit" className="btn btn-primary">Save</button>}
            </div>
          </form>
          <fieldset>
            <legend className="label">Theme</legend>
            <div className="segmented">
              {(['light', 'dark'] as const).map((option) => (
                <button key={option} aria-pressed={theme === option} onClick={() => theme !== option && toggleTheme()} className="capitalize">
                  {option}
                </button>
              ))}
            </div>
          </fieldset>
        </section>

        {archived.length > 0 && (
          <section className="card p-5">
            <h2 className="section-title">Archived workspaces</h2>
            <ul className="mt-2">
              {archived.map((workspace) => (
                <li key={workspace.id} className="flex min-h-11 items-center justify-between gap-3 text-sm">
                  <WorkspaceLabel workspace={workspace} />
                  {roleIn(members, workspace.id, userId) === 'owner' && (
                    <button onClick={() => void editWorkspace(workspace.id, { archivedAt: undefined })} className="btn btn-ghost">Restore</button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}

        <button onClick={signOut} className="btn btn-quiet">Sign out</button>
      </div>
    </Page>
  );
}
