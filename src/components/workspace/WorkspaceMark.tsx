import type { CSSProperties } from 'react';
import type { Workspace } from '@/lib/workspaces';

/** Exposes the workspace colour to the .ws-* classes. */
export const wsStyle = (workspace: Pick<Workspace, 'color'>) =>
  ({ '--ws': `var(--ws-${workspace.color})` }) as CSSProperties;

export function WorkspaceTile({ workspace, size = 'md' }: { workspace: Workspace; size?: 'sm' | 'md' }) {
  return (
    <span
      style={wsStyle(workspace)}
      aria-hidden="true"
      className={`ws-tile grid shrink-0 place-items-center font-semibold ${
        size === 'md' ? 'h-8 w-8 rounded-[9px] text-sm' : 'h-6 w-6 rounded-[7px] text-2xs'
      }`}
    >
      {workspace.name.charAt(0).toUpperCase()}
    </span>
  );
}

/** Always pairs the colour with the name, so colour is never the only cue. */
export function WorkspaceLabel({ workspace }: { workspace: Workspace }) {
  return (
    <span style={wsStyle(workspace)} className="inline-flex min-w-0 items-center gap-1.5">
      <span className="ws-dot h-1.5 w-1.5 shrink-0 rounded-full" aria-hidden="true" />
      <span className="truncate">{workspace.name}</span>
    </span>
  );
}
