'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { Icon, type IconName } from '@/components/ui/Icon';
import { WorkspaceList } from '@/components/workspace/WorkspaceList';
import { useCurrentWorkspace, useWorkspaceHref } from '@/hooks/useWorkspaces';
import { useUi } from '@/store/useUi';
import { GLOBAL_NAV, workspaceNav } from './nav';
import { NavLinks } from './NavLinks';

export function MobileNav() {
  const pathname = usePathname();
  const current = useCurrentWorkspace();
  const href = useWorkspaceHref();
  const [menuOpen, setMenuOpen] = useState(false);
  const setQuickAdd = useUi((s) => s.setQuickAdd);
  const setPaletteOpen = useUi((s) => s.setPaletteOpen);
  const close = () => setMenuOpen(false);

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-line bg-bg-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        <Tab icon="today" label="My Day" href="/" active={pathname === '/'} />
        <Tab icon="calendar" label="Calendar" href="/calendar" active={pathname === '/calendar'} />
        <Tab icon="tasks" label="Tasks" href="/tasks" active={pathname === '/tasks'} />
        <button
          onClick={() => setQuickAdd({ workspaceId: current?.id })}
          aria-label="New task"
          className="grid h-14 place-items-center"
        >
          <span className="grid h-10 w-10 place-items-center rounded-full bg-accent text-bg-raised">
            <Icon name="plus" size={20} />
          </span>
        </button>
        <Tab icon="search" label="Search" onClick={() => setPaletteOpen(true)} />
        <Tab icon="menu" label="Menu" onClick={() => setMenuOpen(true)} active={pathname.startsWith('/w/') || pathname === '/goals'} />
      </nav>

      {menuOpen && (
        <Dialog label="Menu" variant="left" onClose={close}>
          <div className="flex h-full flex-col gap-5 overflow-y-auto p-3 pb-[calc(env(safe-area-inset-bottom)+0.75rem)]">
            <div className="flex items-center justify-between pl-2">
              <span className="text-sm font-semibold">Workspaces</span>
              <button onClick={close} className="btn btn-ghost btn-icon" aria-label="Close menu">
                <Icon name="close" />
              </button>
            </div>
            <WorkspaceList onChoose={close} />
            {/* The rest are in the bar at the bottom. */}
            <NavLinks label="More" items={GLOBAL_NAV.filter((item) => item.href === '/goals')} onNavigate={close} />
            {current && (
              <div>
                <p className="mb-1.5 px-2.5 text-2xs font-medium text-ink-tertiary">{current.name}</p>
                <NavLinks label={current.name} items={workspaceNav(current, href(current))} onNavigate={close} />
              </div>
            )}
          </div>
        </Dialog>
      )}
    </>
  );
}

function Tab({
  icon,
  label,
  active = false,
  href,
  onClick,
}: {
  icon: IconName;
  label: string;
  active?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const className = `flex h-14 flex-col items-center justify-center gap-1 text-2xs font-medium ${
    active ? 'text-accent' : 'text-ink-tertiary'
  }`;
  const content = (
    <>
      <Icon name={icon} size={20} />
      {label}
    </>
  );
  return href ? (
    <Link href={href} className={className} aria-current={active ? 'page' : undefined}>{content}</Link>
  ) : (
    <button onClick={onClick} className={className}>{content}</button>
  );
}
