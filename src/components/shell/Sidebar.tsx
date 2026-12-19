'use client';

import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { WorkspaceTile, wsStyle } from '@/components/workspace/WorkspaceMark';
import { useCurrentWorkspace, useOpenCounts, useWorkspaceHref, useWorkspaces } from '@/hooks/useWorkspaces';
import type { Workspace } from '@/lib/workspaces';
import { useUi } from '@/store/useUi';
import { workspaceNav } from './nav';
import { NavCount, NavLinks } from './NavLinks';

export function Sidebar() {
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const toggleSidebar = useUi((s) => s.toggleSidebar);
  const setNewWorkspaceOpen = useUi((s) => s.setNewWorkspaceOpen);
  const { due, doneToday, perWorkspace } = useOpenCounts();
  const workspaces = useWorkspaces();
  const iconButton =
    'grid h-8 w-8 shrink-0 place-items-center rounded-control text-ink-tertiary transition-colors hover:bg-bg-inset hover:text-ink-primary';

  return (
    <aside
      // Sits under the header: 88px is its height including margins.
      className={`sticky top-[88px] z-20 mb-3 hidden h-[calc(100dvh-100px)] shrink-0 flex-col rounded-[18px] border border-line/80 bg-bg-surface shadow-card transition-[width] duration-200 md:flex print:hidden ${
        collapsed ? 'w-[68px]' : 'w-[256px]'
      }`}
    >
      <div className={`flex shrink-0 items-center px-3 pb-1 pt-3 ${collapsed ? 'flex-col gap-1' : ''}`}>
        {!collapsed && <h2 className="min-w-0 flex-1 pl-2 text-ui font-semibold">Workspaces</h2>}
        <button onClick={() => setNewWorkspaceOpen(true)} aria-label="New workspace" title="New workspace" className={iconButton}>
          <Icon name="plus" size={16} />
        </button>
        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          className={iconButton}
        >
          <Icon name="panel" size={16} />
        </button>
      </div>
      <nav aria-label="Workspaces" className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-1">
        {workspaces.map((workspace) => (
          <WorkspaceGroup key={workspace.id} workspace={workspace} counts={perWorkspace.get(workspace.id)!} collapsed={collapsed} />
        ))}
      </nav>
      {!collapsed && (
        <div className="shrink-0 p-3">
          <Today done={doneToday} due={due} />
        </div>
      )}
    </aside>
  );
}

/** A workspace and its pages. The one you are in opens by itself. */
function WorkspaceGroup({
  workspace,
  counts,
  collapsed,
}: {
  workspace: Workspace;
  counts: { open: number; overdue: number };
  collapsed: boolean;
}) {
  const href = useWorkspaceHref()(workspace);
  const isCurrent = useCurrentWorkspace()?.id === workspace.id;
  const open = useUi((s) => s.workspaceOpen[workspace.id]) ?? isCurrent;
  const setOpen = useUi((s) => s.setWorkspaceOpen);
  const pagesId = `pages-${workspace.id}`;

  if (collapsed) {
    return (
      <div style={wsStyle(workspace)}>
        <Link
          href={href}
          title={workspace.name}
          aria-label={workspace.name}
          className="grid h-11 place-items-center rounded-control transition-colors hover:bg-bg-inset/60"
        >
          <WorkspaceTile workspace={workspace} size="sm" />
        </Link>
        {isCurrent && <NavLinks label={workspace.name} items={workspaceNav(workspace, href)} collapsed />}
      </div>
    );
  }

  return (
    <div style={wsStyle(workspace)}>
      <div className="flex h-10 items-center rounded-control pr-1 transition-colors hover:bg-bg-inset/60">
        <Link href={href} className="flex h-full min-w-0 flex-1 items-center gap-2.5 rounded-control pl-2 text-ui font-medium text-ink-primary">
          <WorkspaceTile workspace={workspace} size="sm" />
          <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
          {counts.open > 0 && <NavCount value={counts.open} overdue={counts.overdue} />}
        </Link>
        <button
          onClick={() => setOpen(workspace.id, !open)}
          aria-expanded={open}
          aria-controls={pagesId}
          aria-label={`${workspace.name} pages`}
          className="ml-1 grid h-8 w-7 shrink-0 place-items-center rounded-[7px] text-ink-tertiary hover:text-ink-primary"
        >
          <Icon name="chevron" size={15} className={`transition-transform duration-200 ${open ? '' : '-rotate-90'}`} />
        </button>
      </div>
      <div
        id={pagesId}
        className={`grid transition-[grid-template-rows,opacity,visibility] duration-200 ease-out ${open ? 'grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0'}`}
      >
        <div className="overflow-hidden">
          <div className="ml-5 border-l border-line pb-1 pl-2 pr-px pt-1">
            <NavLinks label={workspace.name} items={workspaceNav(workspace, href)} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** Today at a glance, from every page. */
function Today({ done, due }: { done: number; due: number }) {
  const total = done + due;
  return (
    <Link href="/" className="block rounded-card border border-line bg-bg-raised p-3 transition-colors hover:border-ink-faint/50">
      <span className="flex items-baseline justify-between text-xs">
        <span className="font-semibold text-ink-primary">Today</span>
        <span className="tabular-nums text-ink-tertiary">{total ? `${done} of ${total} done` : 'Nothing planned'}</span>
      </span>
      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-accent/15" aria-hidden="true">
        <span
          className="block h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
          style={{ width: `${total ? (done / total) * 100 : 0}%` }}
        />
      </span>
    </Link>
  );
}
