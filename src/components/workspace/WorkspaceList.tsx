'use client';

import Link from 'next/link';
import { WorkspaceTile } from '@/components/workspace/WorkspaceMark';
import { Icon } from '@/components/ui/Icon';
import { useCurrentWorkspace, useWorkspaceHref, useWorkspaces } from '@/hooks/useWorkspaces';
import { useUi } from '@/store/useUi';

/** The choices offered by the workspace switcher, on desktop and mobile. */
export function WorkspaceList({ onChoose }: { onChoose: () => void }) {
  const workspaces = useWorkspaces();
  const current = useCurrentWorkspace();
  const href = useWorkspaceHref();
  const setNewWorkspaceOpen = useUi((s) => s.setNewWorkspaceOpen);
  const row = 'flex w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors hover:bg-bg-inset';

  return (
    <div className="space-y-0.5">
      <Link href="/" onClick={onChoose} className={row} aria-current={!current ? 'true' : undefined}>
        <span className="grid h-8 w-8 place-items-center rounded-[9px] bg-bg-inset text-ink-secondary">
          <Icon name="today" size={16} />
        </span>
        <Labels name="My Day" hint="Everything, together" />
        {!current && <Icon name="check" size={16} className="text-accent" />}
      </Link>
      {workspaces.map((workspace) => (
        <Link
          key={workspace.id}
          href={href(workspace)}
          onClick={onChoose}
          className={row}
          aria-current={workspace.id === current?.id ? 'true' : undefined}
        >
          <WorkspaceTile workspace={workspace} />
          <Labels name={workspace.name} hint={workspace.kind === 'personal' ? 'Personal · private' : 'Business'} />
          {workspace.id === current?.id && <Icon name="check" size={16} className="text-accent" />}
        </Link>
      ))}
      <button
        onClick={() => {
          onChoose();
          setNewWorkspaceOpen(true);
        }}
        className={`${row} text-ui text-ink-tertiary hover:text-ink-primary`}
      >
        <span className="grid h-8 w-8 place-items-center">
          <Icon name="plus" size={16} />
        </span>
        New workspace
      </button>
    </div>
  );
}

function Labels({ name, hint }: { name: string; hint: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block truncate text-ui font-medium text-ink-primary">{name}</span>
      <span className="block truncate text-2xs text-ink-tertiary">{hint}</span>
    </span>
  );
}
