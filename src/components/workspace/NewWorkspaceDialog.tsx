'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { SaveIndicator } from '@/components/SaveIndicator';
import { Dialog } from '@/components/ui/Dialog';
import { ColorPicker } from '@/components/workspace/ColorPicker';
import type { WorkspaceColor, WorkspaceKind } from '@/lib/workspaces';
import { createWorkspace } from '@/store/actions';

export function NewWorkspaceDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<WorkspaceKind>('business');
  const [color, setColor] = useState<WorkspaceColor>('violet');
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    const id = await createWorkspace(name.trim(), kind, color);
    setBusy(false);
    if (!id) return;
    onClose();
    router.push(`/w/${id}`);
  }

  return (
    <Dialog label="New workspace" onClose={onClose}>
      <form onSubmit={submit} className="space-y-5 p-5">
        <h2 className="display-font text-xl">New workspace</h2>
        <div>
          <label htmlFor="ws-name" className="label">Name</label>
          <input id="ws-name" autoFocus value={name} maxLength={80} onChange={(e) => setName(e.target.value)} className="field" />
        </div>
        <fieldset>
          <legend className="label">Type</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ['business', 'Business', 'Starts with departments. You can add members.'],
                ['personal', 'Personal', 'Starts with life areas. Only ever visible to you.'],
              ] as const
            ).map(([value, title, hint]) => (
              <label
                key={value}
                className="cursor-pointer rounded-control border border-line p-3 transition-colors has-[:checked]:border-accent has-[:checked]:bg-accent/5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent"
              >
                <input type="radio" name="kind" value={value} checked={kind === value} onChange={() => setKind(value)} className="sr-only" />
                <span className="block text-sm font-medium">{title}</span>
                <span className="mt-0.5 block text-xs text-ink-tertiary">{hint}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <ColorPicker value={color} onChange={setColor} />
        <div className="flex items-center justify-between gap-3">
          <SaveIndicator inline />
          <div className="flex gap-2">
            <button type="button" onClick={onClose} className="btn btn-ghost">Cancel</button>
            <button type="submit" disabled={!name.trim() || busy} className="btn btn-primary">Create workspace</button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}
