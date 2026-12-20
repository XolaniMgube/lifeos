'use client';

import { useWorkspaces } from '@/hooks/useWorkspaces';
import { animate } from '@/lib/animate';
import { WorkspaceLabel } from './WorkspaceMark';

/** All workspaces, or one. Not shown while there is only one. */
export function WorkspaceFilter({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const workspaces = useWorkspaces();
  if (workspaces.length < 2) return null;
  return (
    <div role="group" aria-label="Show workspaces" className="segmented">
      <button aria-pressed={!value} onClick={() => animate(() => onChange(null))}>All</button>
      {workspaces.map((w) => (
        <button key={w.id} aria-pressed={value === w.id} onClick={() => animate(() => onChange(w.id))}>
          <WorkspaceLabel workspace={w} />
        </button>
      ))}
    </div>
  );
}
